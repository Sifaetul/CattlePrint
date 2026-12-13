"""Authenticated quality, enrollment and identification endpoints."""

import time
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from starlette.concurrency import run_in_threadpool

from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.uploads import read_normalized_image
from backend.app.models.biometric import MuzzleBiometric
from backend.app.models.cattle import Cattle
from backend.app.models.farm import Farm
from backend.app.schemas.biometric import (
    BiometricRegistrationResponse,
    IdentificationResult,
    QualityCheckResponse,
)
from backend.app.schemas.cattle import CattleResponse
from backend.app.services.inference_service import inference_service
from backend.app.services.matching_service import matching_service
from backend.app.services.storage_service import storage_service

router = APIRouter()


def _quality_response(result) -> QualityCheckResponse:
    return QualityCheckResponse(
        is_valid=result.is_valid,
        blur_score=result.blur_score,
        brightness_score=result.brightness_score,
        contrast_score=result.contrast_score,
        reasons=result.reasons,
        message=result.message,
    )


def _require_model() -> None:
    if not inference_service.model_ready:
        raise HTTPException(
            status_code=503,
            detail="Biometric identification is unavailable until a trained model is installed.",
        )


async def _extract(upload: UploadFile, *, strict_quality: bool):
    image_bytes = await read_normalized_image(upload)
    quality, cropped, embedding = await run_in_threadpool(
        inference_service.process_and_extract_embedding,
        image_bytes,
        strict_quality,
    )
    if strict_quality and not quality.is_valid:
        raise HTTPException(status_code=422, detail=quality.message)
    if cropped is None:
        raise HTTPException(status_code=400, detail=quality.message)
    return image_bytes, quality, cropped, embedding


def _registration_response(cattle_id: str, biometric: MuzzleBiometric, quality) -> BiometricRegistrationResponse:
    return BiometricRegistrationResponse(
        success=True,
        cattle_id=cattle_id,
        biometric_id=biometric.id,
        raw_image_url=None,
        cropped_image_url=None,
        quality_assessment=_quality_response(quality),
        message="Cattle and muzzle record enrolled.",
    )


@router.post("/quality-check", response_model=QualityCheckResponse)
async def check_muzzle_quality(file: UploadFile = File(...)):
    _, quality, _, _ = await _extract(file, strict_quality=False)
    return _quality_response(quality)


@router.post("/register-cattle", response_model=BiometricRegistrationResponse)
async def register_cattle_with_muzzle(
    farm_id: str = Form(..., min_length=1, max_length=36),
    tag_number: str = Form(..., min_length=1, max_length=100),
    breed: str = Form(..., min_length=1, max_length=100),
    gender: str = Form("FEMALE", min_length=1, max_length=20),
    color: Optional[str] = Form(None, max_length=50),
    insurance_policy_no: Optional[str] = Form(None, max_length=100),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Create the cattle profile and biometric in one database transaction."""
    _require_model()
    image_bytes, quality, crop, embedding = await _extract(file, strict_quality=True)
    if embedding is None:
        _require_model()
        raise HTTPException(status_code=503, detail="The trained model could not produce an embedding.")

    farm = await db.get(Farm, farm_id)
    if farm is None:
        raise HTTPException(status_code=404, detail="Farm not found.")

    tag = tag_number.strip()
    existing = await db.execute(select(Cattle.id).where(Cattle.tag_number == tag))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="A cattle record already uses this tag.")

    saved_paths: list[Path] = []
    try:
        cattle = Cattle(
            farm_id=farm_id,
            tag_number=tag,
            breed=breed.strip(),
            gender=gender.strip().upper(),
            color=color.strip() if color else None,
            insurance_policy_no=insurance_policy_no.strip() if insurance_policy_no else None,
            status="ACTIVE",
        )
        db.add(cattle)
        await db.flush()

        raw_path = await storage_service.save_raw_image(image_bytes)
        saved_paths.append(raw_path)
        crop_path = await run_in_threadpool(storage_service.save_cropped_muzzle, crop)
        saved_paths.append(crop_path)

        biometric = MuzzleBiometric(
            cattle_id=cattle.id,
            raw_image_path=str(raw_path),
            cropped_image_path=str(crop_path),
            quality_score=quality.blur_score,
            is_primary=True,
        )
        biometric.embedding = embedding
        db.add(biometric)
        await db.commit()
        await db.refresh(biometric)
        return _registration_response(cattle.id, biometric, quality)
    except Exception:
        await db.rollback()
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise


@router.post("/register-muzzle", response_model=BiometricRegistrationResponse)
async def register_cattle_muzzle(
    cattle_id: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Enroll another muzzle image for a profile created earlier."""
    _require_model()
    image_bytes, quality, crop, embedding = await _extract(file, strict_quality=True)
    if embedding is None:
        _require_model()
        raise HTTPException(status_code=503, detail="The trained model could not produce an embedding.")

    cattle = await db.get(Cattle, cattle_id)
    if cattle is None:
        raise HTTPException(status_code=404, detail="Cattle profile not found.")

    saved_paths: list[Path] = []
    try:
        raw_path = await storage_service.save_raw_image(image_bytes)
        saved_paths.append(raw_path)
        crop_path = await run_in_threadpool(storage_service.save_cropped_muzzle, crop)
        saved_paths.append(crop_path)
        biometric = MuzzleBiometric(
            cattle_id=cattle.id,
            raw_image_path=str(raw_path),
            cropped_image_path=str(crop_path),
            quality_score=quality.blur_score,
            is_primary=True,
        )
        biometric.embedding = embedding
        db.add(biometric)
        await db.commit()
        await db.refresh(biometric)
        return _registration_response(cattle.id, biometric, quality)
    except Exception:
        await db.rollback()
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise


@router.post("/identify", response_model=IdentificationResult)
async def identify_cattle_1_to_n(
    file: UploadFile = File(...),
    top_k: int = Query(3, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    _require_model()
    started = time.perf_counter()
    _, quality, _, probe_embedding = await _extract(file, strict_quality=True)
    if probe_embedding is None:
        _require_model()
        raise HTTPException(status_code=503, detail="The trained model could not produce an embedding.")

    status, score, cattle, candidates = await matching_service.search_1_to_n(
        db=db,
        probe_vector=probe_embedding,
        top_k=top_k,
    )
    await matching_service.log_identification_attempt(
        db=db,
        probe_path="not_retained",
        matched_cattle_id=cattle.id if cattle else None,
        similarity_score=score,
        status=status,
    )

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    if status == "MATCH_CONFIRMED" and cattle is not None:
        message = f"Possible match: tag {cattle.tag_number}. Verify the result in the field."
    elif status == "BORDERLINE":
        message = "The closest result is uncertain. Capture a clearer muzzle image and try again."
    else:
        message = "No registered cattle met the configured match threshold."

    return IdentificationResult(
        matched=status == "MATCH_CONFIRMED",
        status=status,
        similarity_score=score,
        cattle=CattleResponse.model_validate(cattle) if cattle else None,
        top_candidates=candidates,
        quality_assessment=_quality_response(quality),
        processing_time_ms=elapsed_ms,
        message=message,
    )
