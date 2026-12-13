"""API plumbing checks with deterministic embeddings, not animal-accuracy tests."""

import io
import uuid

import numpy as np
import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from backend.app.core.config import settings
from backend.app.core.database import Base, engine, init_db
from backend.app.main import app
from backend.app.services.inference_service import inference_service
from ml_engine.vision.quality_gate import QualityAssessmentResult

TEST_HEADERS = {"Authorization": "Bearer cattleprint-test-only-token-0123456789abcdef"}


def _test_image() -> bytes:
    stream = io.BytesIO()
    Image.new("RGB", (250, 250), (125, 105, 90)).save(stream, format="JPEG")
    return stream.getvalue()


@pytest.mark.asyncio
async def test_api_auth_model_readiness_and_biometric_lifecycle(monkeypatch):
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)

    await init_db()
    assert not inference_service.model_ready
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        health = await client.get("/api/v1/health")
        assert health.status_code == 503
        assert health.json()["model_ready"] is False
        assert (await client.get("/api/v1/farms/")).status_code == 401
        assert (await client.get("/docs")).status_code == 404

        # With no checkpoint, enrollment fails closed instead of creating a random identity.
        no_model = await client.post(
            "/api/v1/biometrics/register-cattle",
            headers=TEST_HEADERS,
            data={"farm_id": "missing", "tag_number": "TEST-1", "breed": "Local"},
            files={"file": ("nose.jpg", _test_image(), "image/jpeg")},
        )
        assert no_model.status_code == 503

        quality = QualityAssessmentResult(
            is_valid=True,
            blur_score=180.0,
            brightness_score=120.0,
            contrast_score=38.0,
            reasons=[],
            message="Image quality is suitable for this API test.",
        )
        vector = [1.0] + [0.0] * 511

        def fake_inference(image_bytes: bytes, strict_quality: bool = False):
            return quality, np.zeros((224, 224, 3), dtype=np.uint8), vector

        monkeypatch.setattr(inference_service, "net", object())
        monkeypatch.setattr(inference_service, "process_and_extract_embedding", fake_inference)

        farm_response = await client.post(
            "/api/v1/farms/",
            headers=TEST_HEADERS,
            json={
                "name": "Test Farm",
                "owner_name": "Test Owner",
                "phone": f"017{uuid.uuid4().hex[:8]}",
                "district": "Pabna",
                "upazila": "Chatmohar",
            },
        )
        assert farm_response.status_code == 200
        farm_id = farm_response.json()["id"]
        tag_number = f"TEST-{uuid.uuid4().hex[:8]}"

        registered = await client.post(
            "/api/v1/biometrics/register-cattle",
            headers=TEST_HEADERS,
            data={"farm_id": farm_id, "tag_number": tag_number, "breed": "Local", "gender": "FEMALE"},
            files={"file": ("nose.jpg", _test_image(), "image/jpeg")},
        )
        assert registered.status_code == 200
        assert registered.json()["raw_image_url"] is None
        cattle_id = registered.json()["cattle_id"]

        duplicate = await client.post(
            "/api/v1/biometrics/register-cattle",
            headers=TEST_HEADERS,
            data={"farm_id": farm_id, "tag_number": tag_number, "breed": "Local"},
            files={"file": ("nose.jpg", _test_image(), "image/jpeg")},
        )
        assert duplicate.status_code == 409

        identified = await client.post(
            "/api/v1/biometrics/identify?top_k=3",
            headers=TEST_HEADERS,
            files={"file": ("nose.jpg", _test_image(), "image/jpeg")},
        )
        assert identified.status_code == 200
        result = identified.json()
        assert result["matched"] is True
        assert result["cattle"]["id"] == cattle_id
        assert result["similarity_score"] == 1.0
        assert len(result["top_candidates"]) == 1

        registry = await client.get("/api/v1/cattle/", headers=TEST_HEADERS)
        assert registry.status_code == 200
        assert len(registry.json()) == 1
        assert "raw_image_path" not in registry.json()[0]["biometrics"][0]

        # Invalid image payloads are rejected before they reach the model pipeline.
        broken_image = await client.post(
            "/api/v1/biometrics/quality-check",
            headers=TEST_HEADERS,
            files={"file": ("bad.jpg", b"not an image", "image/jpeg")},
        )
        assert broken_image.status_code == 400

    monkeypatch.setattr(settings, "MAX_UPLOAD_BYTES", 8)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        oversized = await client.post(
            "/api/v1/biometrics/quality-check",
            headers=TEST_HEADERS,
            files={"file": ("large.jpg", _test_image(), "image/jpeg")},
        )
        assert oversized.status_code == 413
