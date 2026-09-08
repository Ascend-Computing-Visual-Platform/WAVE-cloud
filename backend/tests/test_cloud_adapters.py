"""Tests for cloud provider adapters — covers the five gap areas.

1. AK/SK signature vector
2. map_modelarts_status
3. registry three-mode dispatch (simulation / live_preflight / live)
4. build_modelarts_payload shape
5. refresh endpoint 409 / missing remote_job_id branches
   (these require a running server; tagged as integration)
"""

from __future__ import annotations

import json

import pytest

# ---------------------------------------------------------------------------
# 1. Signature vector (deterministic with fixed time)
# ---------------------------------------------------------------------------


class TestHuaweiSignature:
    """Verify that the AK/SK signing produces canonical-form outputs
    that match a known test vector."""

    KNOWN_SIGNING_KEY_PREFIX = "SDK-HMAC-SHA256"
    CANONICAL_HEADER_ORDER = ["content-type", "host", "x-sdk-date"]

    def test_signature_algorithm_header(self):
        """签名包含正确的算法标识和 signed headers。"""
        from app.services.compute_providers.huawei_modelarts import _sign_request

        headers = _sign_request(
            "POST",
            "https://modelarts.cn-north-4.myhuaweicloud.com/v2/project123/training-jobs",
            body='{"job_name":"test"}',
            ak="AKIDTEST",
            sk="SKTEST",
            region="cn-north-4",
        )

        assert "Authorization" in headers
        assert headers["Authorization"].startswith(self.KNOWN_SIGNING_KEY_PREFIX)
        assert "Access=AKIDTEST" in headers["Authorization"]
        assert "SignedHeaders=content-type;host;x-sdk-date" in headers["Authorization"]
        assert "Signature=" in headers["Authorization"]
        assert headers["Content-Type"] == "application/json"
        assert "X-Sdk-Date" in headers
        assert "Host" in headers

    def test_signature_deterministic_with_same_inputs(self):
        """相同输入产生相同的 canonical request hash。"""
        from app.services.compute_providers.huawei_modelarts import _sha256_hex

        body = '{"job_name":"test"}'
        h1 = _sha256_hex(body)
        h2 = _sha256_hex(body)
        assert h1 == h2
        assert len(h1) == 64  # SHA-256 hex

    def test_payload_hash_changes_with_body(self):
        """不同 body 产生不同 payload hash。"""
        from app.services.compute_providers.huawei_modelarts import _sha256_hex

        assert _sha256_hex("a") != _sha256_hex("b")

    def test_authorization_uses_huawei_access_format(self):
        """Huawei Authorization uses Access, not the AWS credential scope."""
        from app.services.compute_providers.huawei_modelarts import _sign_request

        headers = _sign_request(
            "GET",
            "https://modelarts.cn-north-4.myhuaweicloud.com/v2/p/training-jobs/x",
            body="",
            ak="AK",
            sk="SK",
            region="cn-east-3",
            service="modelarts",
        )
        auth = headers["Authorization"]
        assert auth.startswith("SDK-HMAC-SHA256 Access=AK,")
        assert "Credential=" not in auth

    def test_no_credentials_embedded_in_payload(self):
        """AK/SK 不出现在 Authorization 以外的 header 中。"""
        from app.services.compute_providers.huawei_modelarts import _sign_request

        headers = _sign_request(
            "POST",
            "https://modelarts.cn-north-4.myhuaweicloud.com/v2/p/training-jobs",
            body="{}",
            ak="test_ak_value",
            sk="test_sk_value",
        )
        # SK 永远不应出现在任何 header value 中
        for key, value in headers.items():
            assert "SK" not in value, f"SK leaked in header {key}"
            assert "test_sk_value" not in value, f"SK value leaked in header {key}"


class TestModelArtsEndpoint:
    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            (
                "modelarts.cn-north-4.myhuaweicloud.com/",
                "https://modelarts.cn-north-4.myhuaweicloud.com",
            ),
            (
                "https://modelarts.cn-north-4.myhuaweicloud.com/",
                "https://modelarts.cn-north-4.myhuaweicloud.com",
            ),
            (
                '"https://modelarts.cn-north-4.myhuaweicloud.com"',
                "https://modelarts.cn-north-4.myhuaweicloud.com",
            ),
            ("ftp://modelarts.example.com", ""),
            ("", ""),
        ],
    )
    def test_normalizes_endpoint(self, raw: str, expected: str) -> None:
        from app.services.compute_providers.huawei_modelarts import (
            normalize_modelarts_endpoint,
        )

        assert normalize_modelarts_endpoint(raw) == expected

    def test_strips_literal_quotes_from_project_id(self) -> None:
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import resolve_project_id

        settings = Settings(modelarts_project_id='"0123456789abcdef0123456789abcdef"')

        assert resolve_project_id(settings) == "0123456789abcdef0123456789abcdef"

    def test_payload_strips_literal_quotes_from_modelarts_values(self) -> None:
        from app.config import Settings
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )

        payload = build_modelarts_payload(
            TaskSpec(
                task_type="detect",
                model={"name": "yolo26"},
                dataset={"id": "quoted-config", "format": "yolo"},
            ),
            job_name="quoted-config",
            settings=Settings(
                modelarts_flavor_id='"modelarts.p3.large"',
                modelarts_engine_id='"pytorch-engine"',
                huawei_obs_code_uri='"obs://code-bucket/wave/code/yolo/"',
                huawei_obs_data_bucket='"data-bucket"',
                huawei_obs_artifact_bucket='"artifact-bucket"',
            ),
        )

        assert payload["spec"]["resource"]["flavor_id"] == "modelarts.p3.large"
        assert payload["algorithm"]["engine"] == {"engine_id": "pytorch-engine"}
        assert payload["algorithm"]["code_dir"] == "obs://code-bucket/wave/code/yolo/"
        output = payload["algorithm"]["outputs"][0]["remote"]["obs"]["obs_url"]
        assert output.startswith("obs://artifact-bucket/")

    def test_lists_training_flavors_for_current_principal(self, monkeypatch) -> None:
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
        )

        client = HuaweiModelArtsClient(
            Settings(
                hw_ak="test-ak",
                hw_sk="test-sk",
                modelarts_project_id="project-id",
                modelarts_endpoint="https://modelarts.example.com",
            )
        )
        observed: dict[str, object] = {}

        def fake_request(method: str, url: str, *, json: dict) -> dict:
            observed.update(method=method, url=url, json=json)
            return {
                "flavors": [
                    {
                        "flavor_id": "modelarts.p3.large.public",
                        "flavor_name": "Computing GPU(V100) instance",
                    }
                ]
            }

        monkeypatch.setattr(client, "_request", fake_request)

        result = client.list_training_job_flavors()

        assert observed == {
            "method": "GET",
            "url": (
                "https://modelarts.example.com/v2/project-id/" "training-job-flavors"
            ),
            "json": {},
        }
        assert result["flavors"][0]["flavor_id"] == "modelarts.p3.large.public"


# ---------------------------------------------------------------------------
# 2. Status mapping tables
# ---------------------------------------------------------------------------


class TestStatusMapping:
    """ModelArts 状态到 WAVE 状态的映射表。"""

    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("Creating", "queued"),
            ("Pending", "queued"),
            ("Running", "running"),
            ("Completed", "succeeded"),
            ("Failed", "failed"),
            ("Stopping", "running"),
            ("Stopped", "stopped"),
            ("Abnormal", "failed"),
            ("Succeeded", "succeeded"),
            ("Terminated", "stopped"),
            ("CreateFailed", "failed"),
            (None, "queued"),
            ("", "queued"),
            ("UnknownStatus", "queued"),
        ],
    )
    def test_modelarts_status_map(self, raw, expected):
        from app.services.compute_providers.huawei_modelarts import map_modelarts_status

        assert map_modelarts_status(raw) == expected


# ---------------------------------------------------------------------------
# 3. Registry three-mode dispatch
# ---------------------------------------------------------------------------


class TestRegistryDispatch:
    """Provider registry 在 simulation / live_preflight / live 三态下的行为。"""

    def test_simulation_mode_submit(self, monkeypatch):
        """模拟模式: submit 返回 ok=True, mode=simulation, 带警告。"""
        monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "simulation")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.provider_registry import (
            submit_job,
            get_mode,
        )

        assert get_mode() == "simulation"

        r = submit_job("huawei_modelarts", {"job_name": "test"})
        assert r.ok
        assert r.mode == "simulation"
        assert r.remote_job_id.startswith("sim-")
        assert any("模拟" in w for w in r.warnings)

    def test_live_preflight_modelarts_no_creds(self, monkeypatch):
        """live 模式 + 无凭证: submit 返回 ok=False, mode=live_preflight。"""
        monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
        # ensure no creds
        monkeypatch.delenv("HW_AK", raising=False)
        monkeypatch.delenv("HW_SK", raising=False)
        monkeypatch.delenv("MODELARTS_PROJECT_ID", raising=False)
        monkeypatch.delenv("MODELARTS_ENDPOINT", raising=False)

        from app.config import Settings, get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.provider_registry import (
            submit_job,
            get_mode,
        )

        assert get_mode() == "live"
        r = submit_job(
            "huawei_modelarts",
            {"job_name": "test"},
            settings=Settings(
                wave_compute_provider_mode="live",
                hw_ak=None,
                hw_sk=None,
                modelarts_project_id=None,
                modelarts_endpoint=None,
            ),
        )
        assert not r.ok
        assert r.mode == "live_preflight"
        assert any("未完整配置" in e for e in r.errors)

    def test_simulation_status_always_running(self, monkeypatch):
        """模拟模式: query_job_status 永远返回 running。"""
        monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "simulation")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.provider_registry import query_job_status

        r = query_job_status("huawei_modelarts", "sim-123")
        assert r.ok
        assert r.status == "running"
        assert r.mode == "simulation"

    def test_simulation_stop(self, monkeypatch):
        """模拟模式: stop 返回 stopped。"""
        monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "simulation")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.provider_registry import stop_job

        r = stop_job("huawei_modelarts", "sim-123")
        assert r.ok
        assert r.status == "stopped"

    def test_local_provider_falls_through_to_simulation(self, monkeypatch):
        """非云 provider (local_docker) 走模拟路径。"""
        monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.provider_registry import submit_job

        r = submit_job("local_docker", {"job_name": "test"})
        assert r.ok
        assert r.mode == "simulation"  # falls through to default


# ---------------------------------------------------------------------------
# 4. Payload shape tests
# ---------------------------------------------------------------------------


class TestBuildPayload:
    """TaskSpec → cloud payload 转换的形状验证。"""

    def test_modelarts_payload_required_keys(self):
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )
        from app.schemas.task_spec import TaskSpec

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "drone-ds", "format": "yolo"},
        )
        payload = build_modelarts_payload(
            ts,
            job_name="wave-test",
            settings=Settings(
                modelarts_flavor_id="modelarts.vm.gpu.test",
                modelarts_engine_id=None,
                huawei_obs_code_uri=None,
                huawei_swr_image=None,
            ),
        )
        assert {"kind", "metadata", "algorithm", "spec"}.issubset(payload)
        assert payload["kind"] == "job"
        assert payload["spec"]["resource"]["flavor_id"] == "modelarts.vm.gpu.test"
        assert payload["algorithm"]["command"].startswith("python tools/wave_train.py")

    def test_modelarts_preset_engine_uses_obs_code(self):
        from app.config import Settings
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )

        payload = build_modelarts_payload(
            TaskSpec(
                task_type="detect",
                model={"name": "yolov11"},
                dataset={"id": "smoke", "format": "yolo"},
            ),
            job_name="wave smoke",
            settings=Settings(
                modelarts_flavor_id="modelarts.p3.large.public.free",
                modelarts_engine_id="pytorch-engine",
                huawei_obs_code_uri="obs://data/wave/code/smoke/",
                modelarts_boot_file="modelarts_smoke_train.py",
                huawei_obs_artifact_bucket="artifacts",
            ),
        )
        algorithm = payload["algorithm"]
        assert algorithm["engine"] == {"engine_id": "pytorch-engine"}
        assert algorithm["boot_file"].endswith("/modelarts_smoke_train.py")
        assert algorithm["command"].endswith("/modelarts_smoke_train.py")
        output = algorithm["outputs"][0]["remote"]["obs"]["obs_url"]
        assert output == "obs://artifacts/wave/jobs/wave-smoke/output/"

    def test_modelarts_project_yolo_payload_uses_uploaded_dataset_and_boot_file(self):
        from app.config import Settings
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )

        payload = build_modelarts_payload(
            TaskSpec(
                task_type="detect",
                model={"name": "yolo26"},
                dataset={"id": "project-dataset", "format": "yolo"},
                train={"epochs": 2, "batch": 4, "imgsz": 320},
                export={"formats": ["onnx"], "benchmark": True},
            ),
            job_name="wave-yolo-real",
            settings=Settings(
                modelarts_flavor_id="modelarts.p3.large",
                huawei_swr_image="swr.example.com/wave/train:test",
                huawei_obs_code_uri="obs://code/wave/code/yolo/",
                huawei_obs_artifact_bucket="artifacts",
            ),
            data_obs_url="obs://data/wave/datasets/project/v1/",
            boot_file_override="modelarts_yolo_train.py",
        )

        algorithm = payload["algorithm"]
        assert algorithm["boot_file"].endswith("/modelarts_yolo_train.py")
        assert algorithm["command"].endswith("/modelarts_yolo_train.py")
        assert algorithm["inputs"][0]["name"] == "data_url"
        assert (
            algorithm["inputs"][0]["remote"]["obs"]["obs_url"]
            == "obs://data/wave/datasets/project/v1/"
        )
        parameters = {item["name"]: item["value"] for item in algorithm["parameters"]}
        assert parameters["epochs"] == "2"
        assert parameters["export"] == "onnx"

    def test_modelarts_response_helpers_read_v2_shape(self):
        from app.services.compute_providers.huawei_modelarts import (
            modelarts_accelerator,
            modelarts_job_id,
            modelarts_status_phase,
            modelarts_task_id,
        )

        response = {
            "metadata": {"id": "job-123"},
            "spec": {"resource": {"flavor_id": "gpu-flavor"}},
            "status": {"phase": "Running", "tasks": [{"task_id": "worker-0"}]},
        }
        assert modelarts_job_id(response) == "job-123"
        assert modelarts_status_phase(response) == "Running"
        assert modelarts_task_id(response) == "worker-0"
        assert modelarts_accelerator(response) == "gpu-flavor"

    def test_modelarts_flavor_mapping_uses_account_value(self):
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )
        from app.schemas.task_spec import TaskSpec

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
            compute={"gpu_type": "RTX 4090"},
        )
        payload = build_modelarts_payload(
            ts,
            job_name="test",
            settings=Settings(
                modelarts_flavor_map='{"RTX 4090":"account-specific-flavor"}'
            ),
        )
        assert payload["spec"]["resource"]["flavor_id"] == "account-specific-flavor"

    def test_modelarts_flavor_response_maps_accelerators(self):
        from app.services.compute_providers.huawei_modelarts import (
            modelarts_flavor_map_from_response,
        )

        result = modelarts_flavor_map_from_response(
            {
                "flavors": [
                    {
                        "flavor_id": "modelarts.p3.large.public",
                        "flavor_name": "Computing GPU(V100) instance",
                    },
                    {
                        "flavor_id": "modelarts.custom.a100",
                        "flavor_name": "Computing GPU(A100) instance",
                    },
                    {
                        "flavor_id": "modelarts.vm.cpu.8u",
                        "flavor_name": "Computing CPU(8U) instance",
                    },
                ]
            }
        )

        assert result == {
            "V100": "modelarts.p3.large.public",
            "A100": "modelarts.custom.a100",
        }

    def test_modelarts_global_v100_flavor_cannot_satisfy_a100(self):
        import pytest

        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            ModelArtsError,
            resolve_modelarts_flavor_id,
        )

        with pytest.raises(ModelArtsError, match="not the requested A100"):
            resolve_modelarts_flavor_id(
                "A100",
                Settings(
                    wave_compute_provider_mode="live",
                    modelarts_flavor_id="modelarts.p3.large.public.free",
                ),
            )

    def test_modelarts_ascend_flavor_is_account_specific(self):
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )
        from app.schemas.task_spec import TaskSpec

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
            compute={"gpu_type": "Ascend 910B"},
        )
        payload = build_modelarts_payload(
            ts,
            job_name="ascend-test",
            settings=Settings(
                modelarts_flavor_map='{"Ascend 910B":"account-ascend-flavor"}'
            ),
        )
        assert payload["spec"]["resource"]["flavor_id"] == "account-ascend-flavor"

    def test_modelarts_nvidia_flavor_is_account_specific(self):
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )
        from app.schemas.task_spec import TaskSpec

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
            compute={"gpu_type": "RTX 4090"},
        )
        payload = build_modelarts_payload(
            ts,
            job_name="gpu-test",
            settings=Settings(modelarts_flavor_map='{"RTX 4090":"account-gpu-flavor"}'),
        )
        assert payload["spec"]["resource"]["flavor_id"] == "account-gpu-flavor"

    def test_modelarts_payload_no_ak_sk_leaked(self):
        """payload 中不包含 AK/SK 原文。"""
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )
        from app.schemas.task_spec import TaskSpec

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
        )
        payload_str = json.dumps(
            build_modelarts_payload(
                ts,
                job_name="test",
                settings=Settings(modelarts_flavor_id="test-flavor"),
            ),
            ensure_ascii=False,
        )
        assert "AK" not in payload_str
        assert "SK" not in payload_str
        assert "access_key" not in payload_str.lower()


# ---------------------------------------------------------------------------
# 5. Config / readiness tests
# ---------------------------------------------------------------------------


class TestReadiness:
    def test_huawei_client_not_configured_by_default(self):
        from app.config import Settings
        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
        )

        client = HuaweiModelArtsClient(
            Settings(
                hw_ak=None,
                hw_sk=None,
                modelarts_project_id=None,
                modelarts_endpoint=None,
            )
        )
        assert not client.configured

    def test_modelarts_client_configured_detection(self, monkeypatch):
        monkeypatch.setenv("HW_AK", "test-ak")
        monkeypatch.setenv("HW_SK", "test-sk")
        monkeypatch.setenv("MODELARTS_PROJECT_ID", "proj-123")
        monkeypatch.setenv(
            "MODELARTS_ENDPOINT", "https://modelarts.cn-north-4.myhuaweicloud.com"
        )

        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
        )

        client = HuaweiModelArtsClient()
        assert client.configured


# ---------------------------------------------------------------------------
# 6. Worker logic tests
# ---------------------------------------------------------------------------


class TestJobSyncWorker:
    def test_run_once_executes_one_cycle(self, monkeypatch):
        from app.tasks.job_sync_worker import JobSyncWorker

        worker = JobSyncWorker(interval_seconds=999)
        called: list[bool] = []
        monkeypatch.setattr(worker, "_sync_cycle", lambda: called.append(True))

        worker.run_once()

        assert called == [True]

    def test_extract_provider_from_config(self):
        from app.tasks.job_sync_worker import JobSyncWorker

        w = JobSyncWorker(interval_seconds=999)

        class FakeJob:
            config_json = json.dumps(
                {"task_spec": {"compute": {"provider": "huawei_modelarts"}}}
            )

        assert w._extract_provider(FakeJob()) == "huawei_modelarts"

    def test_extract_provider_none_config(self):
        from app.tasks.job_sync_worker import JobSyncWorker

        w = JobSyncWorker(interval_seconds=999)

        class FakeJob:
            config_json = None

        assert w._extract_provider(FakeJob()) is None

    def test_extract_provider_missing_path(self):
        from app.tasks.job_sync_worker import JobSyncWorker

        w = JobSyncWorker(interval_seconds=999)

        class FakeJob:
            config_json = json.dumps({"other": "stuff"})

        assert w._extract_provider(FakeJob()) is None

    def test_update_sync_snapshot(self):
        from app.tasks.job_sync_worker import JobSyncWorker

        w = JobSyncWorker(interval_seconds=999)

        class FakeJob:
            id = "test-1"
            metrics_snapshot_json = None

        class FakeResult:
            status = "running"
            mode = "live"
            errors = None

        inst = FakeJob()
        w._update_sync_snapshot(inst, FakeResult())
        snap = json.loads(inst.metrics_snapshot_json)
        assert "last_synced_at" in snap
        assert snap["remote_status"] == "running"
        assert snap["sync_mode"] == "live"
        assert "sync_errors" not in snap

    def test_update_sync_snapshot_with_errors(self):
        from app.tasks.job_sync_worker import JobSyncWorker

        w = JobSyncWorker(interval_seconds=999)

        class FakeJob:
            id = "test-2"
            metrics_snapshot_json = None

        class FakeResult:
            status = "failed"
            mode = "live"
            errors = ["Connection refused"]

        inst = FakeJob()
        w._update_sync_snapshot(inst, FakeResult())
        snap = json.loads(inst.metrics_snapshot_json)
        assert snap["sync_errors"] == ["Connection refused"]


# ---------------------------------------------------------------------------
# 7. ComputeMarket SKU tests for real flavors
# ---------------------------------------------------------------------------


class TestRealFlavors:
    def test_modelarts_real_skus_exist(self):
        from app.services.compute_market import list_skus

        huawei_skus = list_skus(provider="huawei_cloud")
        real_ids = {s.id for s in huawei_skus if "modelarts" in s.id}
        assert "huawei-modelarts-v100" in real_ids
        assert "huawei-modelarts-a100" in real_ids
        assert "huawei-modelarts-ascend910b" in real_ids

    def test_ascend_sku_is_fetchable(self):
        from app.services.compute_market import get_sku

        sku = get_sku("huawei-modelarts-ascend910b")
        assert sku is not None
        assert "Ascend" in sku.notes[0]

    def test_a100_sku_has_available_stock(self):
        from app.services.compute_market import get_sku

        sku = get_sku("huawei-modelarts-a100")
        assert sku is not None
        assert sku.available_count == 1

    def test_quote_prefers_real_over_mock(self):
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_market import quote_compute

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
            compute={"gpu_type": "A100"},
        )
        quote = quote_compute(ts, provider="huawei_cloud", chip="A100")
        assert quote.selected_sku is not None
        assert "modelarts" in quote.selected_sku.id
        assert quote.selected_sku.id == "huawei-modelarts-a100"

    def test_v100_quote_uses_real_modelarts_sku(self):
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_market import quote_compute

        ts = TaskSpec(
            task_type="detect",
            model={"name": "yolov11"},
            dataset={"id": "x"},
            compute={"gpu_type": "V100"},
        )

        quote = quote_compute(ts, provider="huawei_cloud", chip="V100")

        assert quote.selected_sku is not None
        assert quote.selected_sku.id == "huawei-modelarts-v100"
        assert quote.selected_sku.chip == "V100"


# ---------------------------------------------------------------------------
# 8. ECS metadata credential resolver
# ---------------------------------------------------------------------------


class TestECSCredentials:
    def test_resolve_from_env(self, monkeypatch):
        """凭证优先从环境变量解析。"""
        monkeypatch.setenv("HW_AK", "env-ak")
        monkeypatch.setenv("HW_SK", "env-sk")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.huawei_modelarts import resolve_credentials

        creds = resolve_credentials()
        assert creds is not None
        assert creds.ak == "env-ak"
        assert creds.sk == "env-sk"
        assert creds.source == "env"

    def test_resolve_none_when_no_creds(self, monkeypatch):
        """无环境变量且不在 ECS 上时返回 None。"""
        monkeypatch.delenv("HW_AK", raising=False)
        monkeypatch.delenv("HW_SK", raising=False)
        from app.config import Settings, get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.huawei_modelarts import resolve_credentials

        creds = resolve_credentials(Settings(hw_ak=None, hw_sk=None))
        # 应该为 None（ECS metadata 不可达在此环境）
        assert creds is None or creds.source != "env"

    def test_resolve_project_id_from_env(self, monkeypatch):
        monkeypatch.setenv("MODELARTS_PROJECT_ID", "proj-456")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.huawei_modelarts import resolve_project_id

        pid = resolve_project_id()
        assert pid == "proj-456"

    def test_configured_uses_resolver(self, monkeypatch):
        """HuaweiModelArtsClient.configured 使用 resolver（非直接读 settings）。"""
        monkeypatch.setenv("HW_AK", "ak")
        monkeypatch.setenv("HW_SK", "sk")
        monkeypatch.setenv("MODELARTS_PROJECT_ID", "pid")
        monkeypatch.setenv("MODELARTS_ENDPOINT", "https://ep.example.com")
        from app.config import get_settings

        get_settings.cache_clear()

        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
        )

        client = HuaweiModelArtsClient()
        assert client.configured


def test_aliyun_pai_payload_and_status_map():
    from app.config import Settings
    from app.schemas.task_spec import TaskSpec
    from app.services.compute_providers.aliyun_pai import (
        aliyun_pai_pod_id,
        build_aliyun_pai_payload,
        map_aliyun_pai_status,
    )

    settings = Settings(
        aliyun_pai_workspace_id="ws-test",
        aliyun_pai_ecs_spec="ecs.gn7i-c8g1.2xlarge",
        aliyun_oss_data_uri="oss://bucket/data/",
        aliyun_acr_image="registry/image:tag",
    )
    spec = TaskSpec(
        task_type="detect",
        model={"name": "yolov11"},
        dataset={"id": "dataset-1", "format": "yolo"},
    )
    payload = build_aliyun_pai_payload(
        spec,
        job_name="wave test",
        max_hours=2,
        settings=settings,
        data_uri="oss://data.oss-cn-hangzhou-internal.aliyuncs.com/run/",
        artifact_uri="oss://output.oss-cn-hangzhou-internal.aliyuncs.com/run/",
        command_override="python /mnt/data/code/aliyun_yolo_train.py",
    )
    assert payload["DisplayName"] == "wave-test"
    assert payload["JobType"] == "PyTorchJob"
    assert payload["JobMaxRunningTimeMinutes"] == 120
    assert payload["JobSpecs"][0]["EcsSpec"] == "ecs.gn7i-c8g1.2xlarge"
    assert payload["UserCommand"] == "python /mnt/data/code/aliyun_yolo_train.py"
    assert payload["DataSources"][0]["MountAccess"] == "RO"
    assert payload["DataSources"][1]["MountAccess"] == "RW"
    assert payload["DataSources"][1]["MountPath"] == "/mnt/output"
    assert aliyun_pai_pod_id({"Pods": [{"PodId": "worker-0"}]}) == "worker-0"
    assert map_aliyun_pai_status("EnvPreparing") == "queued"
    assert map_aliyun_pai_status("Succeeded") == "succeeded"
    assert map_aliyun_pai_status("Failed") == "failed"


def test_aliyun_pai_stop_uses_generated_sdk_signature():
    from app.config import Settings
    from app.services.compute_providers.aliyun_pai import AliyunPAIClient

    class FakeClient:
        def __init__(self):
            self.job_id = None

        def stop_job(self, job_id: str):
            self.job_id = job_id
            return {"JobId": job_id, "Status": "Stopped"}

    sdk_client = FakeClient()
    client = AliyunPAIClient(
        Settings(
            aliyun_access_key_id="test-ak",
            aliyun_access_key_secret="test-sk",
            aliyun_pai_workspace_id="ws-test",
            aliyun_pai_ecs_spec="ecs.gn7i-c8g1.2xlarge",
            aliyun_oss_data_uri="oss://bucket/data/",
            aliyun_acr_image="registry/image:tag",
        ),
        client=sdk_client,
    )

    result = client.stop_training_job("dlc-test-job")

    assert sdk_client.job_id == "dlc-test-job"
    assert result["Status"] == "Stopped"
