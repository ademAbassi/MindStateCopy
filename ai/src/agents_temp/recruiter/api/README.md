# Recruiter Agent API

FastAPI-based REST API for the AI-powered recruitment matching system.

## Current Status: Phase 1 Complete ✅

### Implemented Endpoints

#### Phase 1: Listing Endpoints
- ✅ `GET /api/health` - Health check endpoint
- ✅ `GET /api/cvs` - List all CVs with basic info
- ✅ `GET /api/cvs/{cv_id}` - Get complete CV details by ID
- ✅ `GET /api/job-descriptions` - List all Job Descriptions
- ✅ `GET /api/job-descriptions/{jd_id}` - Get complete JD details by ID

### Coming Next

#### Phase 2: Selection-Based Matching
- `POST /api/cvs/{cv_id}/find-opportunities` - Find matching JDs for existing CV
- `POST /api/job-descriptions/{jd_id}/find-profiles` - Find matching CVs for existing JD

#### Phase 3: Upload + Match
- `POST /api/cvs/upload-and-match` - Upload CV and find matches
- `POST /api/job-descriptions/create-and-match` - Upload JD and find matches

#### Phase 4: CRUD Operations
- `POST /api/cvs` - Upload CV without matching
- `POST /api/job-descriptions` - Upload JD without matching
- `DELETE /api/cvs/{cv_id}` - Delete CV
- `DELETE /api/job-descriptions/{jd_id}` - Delete JD

#### Phase 5: Match History
- `GET /api/matches` - List all matches with optional filters
- `GET /api/matches/{match_id}` - Get detailed match information

## Running the API

```bash
# From the recruiter folder
uvicorn ai.src.agents.recruiter.api:app --reload --port 8000
```

## Testing

Access the interactive API documentation:
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Architecture

```
api/
├── __init__.py              # FastAPI app initialization
├── routes/
│   ├── health.py           # Health check endpoint
│   ├── cvs.py              # CV management endpoints
│   ├── job_descriptions.py # JD management endpoints
│   └── matches.py          # Match retrieval endpoints
└── schemas/
    ├── cv.py               # CV Pydantic models
    ├── job_description.py  # JD Pydantic models
    └── match.py            # Match Pydantic models (TBD)
```

## Dependencies

- FastAPI
- SQLAlchemy
- Pydantic
- python-multipart (for file uploads)

Make sure these are installed or added to your requirements.txt/Pipfile.
