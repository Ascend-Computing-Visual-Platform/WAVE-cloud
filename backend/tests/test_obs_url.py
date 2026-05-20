import pytest

from app.services.obs import parse_obs_url


def test_parse_bucket_virtual_host() -> None:
    server, bucket = parse_obs_url("https://my-bucket.obs.cn-east-3.myhuaweicloud.com")
    assert bucket == "my-bucket"
    assert server == "https://obs.cn-east-3.myhuaweicloud.com"


def test_parse_regional_path() -> None:
    server, bucket = parse_obs_url("https://obs.cn-north-4.myhuaweicloud.com/acvp-data")
    assert bucket == "acvp-data"
    assert server == "https://obs.cn-north-4.myhuaweicloud.com"


def test_parse_empty_raises() -> None:
    with pytest.raises(ValueError):
        parse_obs_url("")
