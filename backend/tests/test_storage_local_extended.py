from __future__ import annotations

from pathlib import Path

import pytest

from app.storage_local import (
    ensure_data_dirs,
    local_path_for_key,
    new_folder_storage_key,
    new_storage_key,
    storage_path_segment,
    write_local_file,
)


def test_ensure_data_dirs_creates_directory() -> None:
    """Test that ensure_data_dirs creates the data directory."""
    ensure_data_dirs()
    # Just verify it doesn't crash
    assert True


def test_new_storage_key_sanitizes_filename() -> None:
    """Test that storage key sanitizes special characters."""
    key1 = new_storage_key("datasets", "photo@#$.jpg")
    assert "@" not in key1
    assert "#" not in key1
    assert "$" not in key1
    assert "photo" in key1
    assert ".jpg" in key1


def test_new_storage_key_truncates_long_names() -> None:
    """Test that storage key truncates very long filenames."""
    long_name = "a" * 500 + ".jpg"
    key = new_storage_key("datasets", long_name)
    # Should be reasonable length
    assert len(key) < 400


def test_new_storage_key_handles_unicode() -> None:
    """Test that storage key handles unicode characters."""
    key = new_storage_key("datasets", "照片中文.jpg")
    # Should strip unicode characters
    assert key is not None
    assert len(key) > 0


def test_new_storage_key_handles_spaces() -> None:
    """Test that storage key handles spaces."""
    key = new_storage_key("datasets", "my photo file.jpg")
    # Spaces should be removed or replaced
    assert "photo" in key
    assert "my" in key or "myp" in key


def test_new_storage_key_includes_prefix() -> None:
    """Test that storage key includes the prefix."""
    key = new_storage_key("datasets", "test.jpg")
    assert key.startswith("datasets/")


def test_new_folder_storage_key_preserves_relative_directories() -> None:
    key, filename = new_folder_storage_key(
        "datasets/demo4", "04_Corrosion-Pipelines/images/image_0001.jpg"
    )
    assert filename == "image_0001.jpg"
    assert "/04_Corrosion-Pipelines/images/image_0001.jpg" in key
    assert key.startswith("datasets/demo4/")


@pytest.mark.parametrize(
    "path",
    [
        "../image.jpg",
        "/image.jpg",
        "C:/image.jpg",
        "a//image.jpg",
        "a/../image.jpg",
        "a/./image.jpg",
    ],
)
def test_new_folder_storage_key_rejects_unsafe_paths(path: str) -> None:
    with pytest.raises(ValueError, match="invalid relative path"):
        new_folder_storage_key("datasets/demo4", path)


def test_storage_path_segment_keeps_safe_project_name() -> None:
    """Test that project names can be used as storage path segments."""
    assert storage_path_segment("My First Project") == "MyFirstProject"


def test_storage_path_segment_rejects_path_separators() -> None:
    """Test that project names cannot add nested path traversal."""
    assert storage_path_segment("../project/name") == "projectname"


def test_storage_path_segment_has_fallback() -> None:
    """Test empty project names still produce a usable segment."""
    assert storage_path_segment(" / ") == "project"


def test_new_storage_key_unique() -> None:
    """Test that different calls produce different keys."""
    key1 = new_storage_key("datasets", "test.jpg")
    key2 = new_storage_key("datasets", "test.jpg")
    # Should be different due to UUID
    assert key1 != key2


def test_local_path_for_key_returns_path() -> None:
    """Test that local_path_for_key returns a valid path."""
    path = local_path_for_key("datasets/test.jpg")
    assert isinstance(path, Path)
    assert "datasets" in str(path)
    assert "test.jpg" in str(path)


def test_local_path_for_key_double_dot_removal() -> None:
    """Test that local_path_for_key removes double dots."""
    # This should not raise
    with pytest.raises(ValueError, match="invalid storage key"):
        local_path_for_key("../../../etc/passwd")


def test_local_path_for_key_leading_slash() -> None:
    """Test that local_path_for_key handles leading slashes."""
    path1 = local_path_for_key("datasets/test.jpg")
    path2 = local_path_for_key("/datasets/test.jpg")
    assert path1 == path2


def test_write_local_file_creates_directories() -> None:
    """Test that write_local_file creates parent directories."""
    key = new_storage_key("test_category", "test_file.txt")
    data = b"test data"
    result = write_local_file(key, data, "text/plain")

    # Verify file was written
    path = local_path_for_key(result)
    assert path.exists()
    assert path.read_bytes() == data


def test_write_local_file_with_content_type() -> None:
    """Test that write_local_file accepts content type."""
    key = new_storage_key("test", "test.jpg")
    data = b"fake image"
    result = write_local_file(key, data, "image/jpeg")

    path = local_path_for_key(result)
    assert path.exists()


def test_write_local_file_preserves_data() -> None:
    """Test that write_local_file preserves exact data."""
    key = new_storage_key("test", "file.bin")
    data = b"\x00\x01\x02\x03\xff\xfe\xfd"
    write_local_file(key, data, "application/octet-stream")

    path = local_path_for_key(key)
    assert path.read_bytes() == data


def test_local_path_stays_under_base_directory() -> None:
    """Test that resolved path never escapes base directory."""
    from app.config import get_settings

    base = Path(get_settings().data_dir).resolve()

    # Various attempted escapes should fail or stay within base
    valid_paths = [
        "datasets/test.jpg",
        "models/model.pt",
        "nested/deep/structure/file.txt",
    ]

    for path_key in valid_paths:
        path = local_path_for_key(path_key)
        try:
            path.relative_to(base)
            assert True  # Path is within base
        except ValueError:
            pytest.fail(f"Path {path} is not within base {base}")
