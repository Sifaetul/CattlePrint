# CattlePrint

CattlePrint contains an Android app, a FastAPI service and model-training code for cattle records and muzzle-image matching. The Android app connects to a CattlePrint server that you operate.

## Project status

The repository does not contain trained model weights or a field dataset. The service now reports itself as not ready and refuses enrollment or identification until a compatible trained checkpoint is installed. This prevents a randomly initialized network from creating misleading cattle matches.

The configured similarity thresholds are provisional. The repository has no independent field evaluation showing recognition accuracy, false-match rates or performance across breeds, ages, lighting and capture sessions. Do not use the current model for insurance claims, loans, ownership disputes or other decisions that need verified identity.

The API described in this repository is a separate service from the PraniSheba API. Do not enter a PraniSheba API key in the CattlePrint app.

## What is included

- `mobile_app/` is the Flutter Android client. It can scan a close muzzle photo, enroll a cattle record, add a farm and browse the registry.
- `backend/` contains the authenticated FastAPI routes, database models, image handling and matching code.
- `ml_engine/` contains the quality checks, crop helper, embedding network and training command.
- `frontend/` is an older browser prototype. The supported field workflow is the Flutter app.
- `docs/FIELD_COLLECTION_PROTOCOL.md` contains image collection guidance.

## Requirements

- Python 3.11 for the backend and training code.
- Docker Compose for the PostgreSQL service, or a local SQLite database for development.
- Flutter 3.38 or newer, Android SDK, and Java 17 or newer for the Android app.
- Android 7.0 (API 24) or newer on the phone.

## Run the API locally

Create a Python environment and install the project requirements:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Set a strong API token before starting the server. Keep it outside source control:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set the generated value as `API_ACCESS_TOKEN`, then start the service:

```bash
export API_ACCESS_TOKEN="paste-the-generated-value-here"
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

The local default database is `cattleprint.db`. It is ignored by Git. Set `DATABASE_URL` to use another SQLite file or PostgreSQL database. Interactive API docs are disabled unless `DEBUG=true` is set explicitly.

The unauthenticated readiness route is `GET /api/v1/health`. A `503` response means one or more dependencies are not ready. `model_ready: false` means the service has no usable trained checkpoint. Quality checks can run without a checkpoint; enrollment and identification cannot.

## Run with Docker Compose

Copy `.env.example` to `.env`, replace both secret values with long random strings, and keep `.env` private:

```bash
cp .env.example .env
docker compose up --build
```

The database and API ports bind to `127.0.0.1` by default. The API uses PostgreSQL and stores enrollment photos in a private Docker volume. Place a compatible checkpoint at `model/cattleprint_arcface_best.pt` before starting the API if you intend to use enrollment or identification. Without it, the service remains in a degraded state and those routes return `503`.

For a deployment beyond local development, use HTTPS, a managed database, restricted network access, encrypted storage and an operator-managed backup and retention policy. The Compose token is a single shared credential for one deployment; it is not a multi-user account system.

`render.yaml` is a starting point only. Configure a durable database, persistent image storage, API token and trained model before using it with real records.

## API routes

Every route below requires `Authorization: Bearer <API_ACCESS_TOKEN>` except the health route.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | Reports database, storage, token and model readiness |
| GET, POST | `/api/v1/farms/` | List farms or add a farm |
| GET, POST | `/api/v1/cattle/` | List cattle or add a cattle profile |
| GET | `/api/v1/cattle/{cattle_id}` | Read one cattle profile |
| POST | `/api/v1/biometrics/quality-check` | Check a muzzle photo without requiring model weights |
| POST | `/api/v1/biometrics/register-cattle` | Add a cattle profile and muzzle record in one request |
| POST | `/api/v1/biometrics/register-muzzle` | Add a muzzle record to an existing profile |
| POST | `/api/v1/biometrics/identify?top_k=3` | Search the registered cattle gallery |

Image uploads are limited to 20 MB and 24 megapixels. JPEG, PNG and WebP files are checked and converted to JPEG before processing. Uploads are not served from a public URL. Identification probe photos are not retained; enrollment photos are stored with random filenames and their paths are not returned to the app.

## Android app

Install dependencies and run the app checks:

```bash
cd mobile_app
flutter pub get
flutter analyze
flutter test
```

The app asks for a server address and CattlePrint bearer token in Settings. Enter the server origin only, such as `https://api.example.com`; the app adds `/api/v1`. The token is stored with Android secure storage. Release builds reject non-HTTPS addresses. Debug builds allow HTTP for local development; the Android emulator can reach a host machine at `http://10.0.2.2:8000`.

Build an APK after configuring a signing key in the ignored file `mobile_app/android/key.properties`:

```properties
storeFile=/absolute/path/to/cattleprint-upload.jks
storePassword=your-local-store-password
keyAlias=cattleprint
keyPassword=your-local-key-password
```

Then run:

```bash
flutter build apk --release
```

Keep the keystore and `key.properties` out of Git and make a secure backup. A release APK built without a signing key is not suitable for installation or distribution. A debug APK is useful for development only.

## Train a checkpoint

Prepare separate training and held-out validation folders, with one subfolder per cattle identity and images from separate capture sessions where possible:

```text
data/
  train/
    cow-001/
    cow-002/
  validation/
    cow-001/
    cow-002/
```

Run training with:

```bash
python -m ml_engine.train --data-dir data/train --validation-dir data/validation --epochs 5
```

The checkpoint is written to `ml_engine/weights/cattleprint_arcface_best.pt`. This training command is provided as a starting point, not as a validated production process. A held-out score from a small dataset is not evidence of field accuracy. Validate with independent farms, animals, operators, devices, weather and time-separated images before enabling real identification.

## Security and field limits

- Keep farmer records, embeddings, images, API tokens, database backups and signing keys out of public repositories and APK assets.
- The API currently uses one deployment-wide bearer token. Add per-user accounts, farm-level access rules, audit administration and token rotation before serving multiple independent organizations.
- Enrollment photos and biometric vectors are sensitive records. Restrict database and disk access, use encrypted storage, document consent and retention, and define a deletion process before collecting real farmer data.
- The repository does not implement live capture checks, photo or screen spoof detection, GPS proof, QR or RFID filtering, offline enrollment and sync, or side-profile weight estimation. The field research notes recommend these areas, but the app must not imply that they are already available.
- Muzzle matching alone is not proof of ownership or liveness. Check the animal tag and physical animal before relying on a result.
- Earlier public repository history contained a SQLite database with farmer details and biometric records. Removing it from the current files does not remove previous Git history. The repository owner must review the old history, rotate any exposed credentials and arrange a history purge before treating that public repository as clean.
- Older APK files contain a PraniSheba test credential in their bundled web assets. Do not distribute those APKs. Revoke or rotate that credential with its issuer and use a server-side integration if PraniSheba API access is needed.

## Checks

Run backend checks from the repository root after installing requirements:

```bash
PYTHONPATH=. pytest -q
```

The API lifecycle test uses deterministic test embeddings to check authentication, request validation, database writes and response handling. The image and model tests cover code behavior only. They do not establish animal recognition accuracy or production readiness.
