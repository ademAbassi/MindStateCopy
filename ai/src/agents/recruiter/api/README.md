# Recruiter Agent API - Integration Guide

## 📋 Quick Reference

- All endpoints return JSON responses
- File uploads use `multipart/form-data`
- JSON bodies must be proper objects, not stringified

---

## 🔍 API Endpoints

### Phase 1: Data Retrieval

#### 1. Health Check
```
GET /api/health
```

**Response**:
```json
{
  "status": "healthy",
  "database": "connected"
}
```

---

#### 2. List All CVs
```
GET /api/cvs
```

**Response**:
```json
{
  "cvs": [
    {
      "id": 123,
      "resource_id": "uuid-string",
      "filename": "resume.pdf",
      "category_specific": "Développeur Fullstack",
      "category_global": "Développeur Fullstack",
      "seniorite": "Senior",
      "annee_experience": 8,
      "created_at": "2025-11-30T12:00:00Z"
    }
  ],
  "total": 1
}
```

---

#### 3. Get CV Details
```
GET /api/cvs/{cv_id}
```

**Parameters**:
- `cv_id` (path, integer, required): CV identifier

**Response**:
```json
{
  "id": 123,
  "resource_id": "uuid-string",
  "file_path": "cvs/20251130_resume.pdf",
  "raw_text": "extracted text...",
  "category_specific": "Développeur Fullstack",
  "category_global": "Développeur Fullstack",
  "stack_principal": "React, Node.js",
  "competences_principales": ["React", "Node.js", "TypeScript"],
  "competences_peripheriques": ["Docker", "AWS"],
  "experiences_precedentes": [...],
  "seniorite": "Senior",
  "annee_experience": 8,
  "secteur_experience": ["Banking", "Telecom"],
  "langues": ["French", "English"],
  "diplomes_formations_certificats": [...],
  "fraicheur_competences": "Recent (last 6 months)",
  "created_at": "2025-11-30T12:00:00Z"
}
```

**Error Responses**:
- `404`: CV not found

---

#### 4. List All Job Descriptions
```
GET /api/job-descriptions
```

**Response**:
```json
{
  "job_descriptions": [
    {
      "id": 456,
      "resource_id": "uuid-string",
      "filename": "job_posting.pdf",
      "category_specific": "Développeur Backend",
      "category_global": "Développeur Backend",
      "seniorite_souhaitee": "Confirmé",
      "stack_principal": "Python, Django",
      "created_at": "2025-11-30T13:00:00Z"
    }
  ],
  "total": 1
}
```

---

#### 5. Get Job Description Details
```
GET /api/job-descriptions/{jd_id}
```

**Parameters**:
- `jd_id` (path, integer, required): Job Description identifier

**Response**: Similar structure to CV details with JD-specific fields.

**Error Responses**:
- `404`: Job Description not found

---

### Phase 2: Matching

#### 6. Find Opportunities for CV
```
POST /api/cvs/{cv_id}/find-opportunities
```

**Parameters**:
- `cv_id` (path, integer, required): CV identifier

**Request Body**: None

**Response**:
```json
{
  "cv_id": 123,
  "cv_resource_id": "uuid-string",
  "total_opportunities_analyzed": 25,
  "total_matches_found": 10,
  "matches": [
    {
      "jd_id": 456,
      "jd_title": "Développeur Backend Senior",
      "category_match_score": 0.93,
      "matching_competences_principales": 0.85,
      "matching_competences_peripheriques": 0.70,
      "matching_competences_global": 0.80,
      "matching_seniorite": 1.0,
      "matching_secteur": 0.60,
      "score_global": 0.87,
      "recommendation": "Go",
      "commentaire": "Excellent fit for the position...",
      "passed_prefilter": true
    }
  ]
}
```

**Error Responses**:
- `404`: CV not found

---

#### 7. Find Profiles for Job Description
```
POST /api/job-descriptions/{jd_id}/find-profiles
```

**Parameters**:
- `jd_id` (path, integer, required): Job Description identifier

**Request Body**: None

**Response**:
```json
{
  "jd_id": 456,
  "jd_resource_id": "uuid-string",
  "total_profiles_analyzed": 50,
  "total_matches_found": 15,
  "matches": [
    {
      "cv_id": 123,
      "cv_resource_id": "uuid-string",
      "cv_category": "Développeur Fullstack",
      "category_match_score": 0.93,
      "matching_competences_global": 0.85,
      "matching_seniorite": 1.0,
      "matching_secteur": 0.60,
      "score_global": 0.87,
      "recommendation": "Go",
      "commentaire": "Strong candidate...",
      "passed_prefilter": true
    }
  ]
}
```

**Error Responses**:
- `404`: Job Description not found

---

### Phase 3: Upload & Match

#### 8. Upload CV and Find Matches
```
POST /api/cvs/upload-and-match
```

**Parameters**:
- `top_n` (query, integer, optional, default=10, max=50): Number of top matches to return

**Request Body** (multipart/form-data):
- `file`: CV file (PDF, DOCX, TXT)

**Response**: Same as "Find Opportunities for CV" with additional CV details

---

#### 9. Upload Multiple CVs (Batch)
```
POST /api/cvs/upload-multiple
```

**Parameters**:
- `categorize` (query, boolean, optional, default=true): Run AI categorization

**Request Body** (multipart/form-data):
- `files`: Array of CV files

**Response**:
```json
{
  "processed": [
    {
      "id": 123,
      "file_path": "cvs/20251130_resume1.pdf",
      "category": "Développeur Backend",
      "analysis": {...}
    }
  ],
  "errors": [
    {
      "filename": "corrupted.pdf",
      "error": "Failed to extract text"
    }
  ],
  "success_count": 4,
  "failed_count": 1
}
```

---

#### 10. Upload JD and Find Matches
```
POST /api/job-descriptions/upload-and-match
```

**Parameters**:
- `top_n` (query, integer, optional, default=10, max=50): Number of top matches to return

**Request Body** (multipart/form-data):
- `file`: Job Description file (PDF, DOCX, TXT)

**Response**: Same as "Find Profiles for JD" with additional JD details

---

#### 11. Create JD from Text and Find Matches
```
POST /api/job-descriptions/create-and-match
```

**Parameters**:
- `top_n` (query, integer, optional, default=10, max=50): Number of top matches to return

**Request Body** (application/json):
```json
{
  "raw_text": "Job description text here (min 50 characters)"
}
```

⚠️ **Important**: Send as JSON object with `raw_text` field, not as a raw string.

**Response**: Same as "Find Profiles for JD" with additional JD details

---

### Phase 4: CRUD Operations

#### 12. Upload CV (Without Matching)
```
POST /api/cvs
```

**Parameters**:
- `categorize` (query, boolean, optional, default=true): Run AI categorization

**Request Body** (multipart/form-data):
- `file`: CV file (PDF, DOCX, TXT)

**Response**:
```json
{
  "id": 123,
  "resource_id": "uuid-string",
  "file_path": "cvs/20251130_resume.pdf",
  "category_specific": "Développeur Fullstack",
  "category_global": "Développeur Fullstack",
  "seniorite": "Senior",
  "message": "CV uploaded successfully"
}
```

---

#### 13. Upload JD (Without Matching)
```
POST /api/job-descriptions
```

**Parameters**:
- `normalize` (query, boolean, optional, default=true): Run AI normalization

**Request Body** (multipart/form-data):
- `file`: Job Description file (PDF, DOCX, TXT)

**Response**:
```json
{
  "id": 456,
  "resource_id": "uuid-string",
  "file_path": "jds/20251130_job.pdf",
  "category_specific": "Développeur Backend",
  "category_global": "Développeur Backend",
  "seniorite_souhaitee": "Senior",
  "stack_principal": "Python, Django",
  "message": "Job Description uploaded successfully"
}
```

---

#### 14. Create JD from Text (Without Matching)
```
POST /api/job-descriptions/create
```

**Parameters**:
- `normalize` (query, boolean, optional, default=true): Run AI normalization

**Request Body** (application/json):
```json
{
  "raw_text": "Job description text here (min 50 characters)"
}
```

⚠️ **Important**: Send as JSON object with `raw_text` field, not as a raw string.

**Response**:
```json
{
  "id": 456,
  "resource_id": "uuid-string",
  "category_specific": "Développeur Backend",
  "category_global": "Développeur Backend",
  "seniorite_souhaitee": "Senior",
  "stack_principal": "Python, Django",
  "message": "Job Description created successfully"
}
```

---

#### 15. Delete CV
```
DELETE /api/cvs/{cv_id}
```

**Parameters**:
- `cv_id` (path, integer, required): CV identifier

**Response**:
```json
{
  "message": "CV 123 deleted successfully",
  "id": 123
}
```

**Error Responses**:
- `404`: CV not found

**Note**: Also deletes associated file from storage and all match records.

---

#### 16. Delete Job Description
```
DELETE /api/job-descriptions/{jd_id}
```

**Parameters**:
- `jd_id` (path, integer, required): Job Description identifier

**Response**:
```json
{
  "message": "Job Description 456 deleted successfully",
  "id": 456
}
```

**Error Responses**:
- `404`: Job Description not found

**Note**: Also deletes associated file from storage and all match records.

---

### Phase 5: Match History

#### 17. List Matches (with filters)
```
GET /api/matches
```

**Parameters** (all optional):
- `cv_id` (query, integer): Filter by CV ID
- `jd_id` (query, integer): Filter by Job Description ID
- `min_score` (query, float, 0.0-1.0): Minimum global score
- `recommendation` (query, string): Filter by recommendation ("Go", "À challenger", "Non pertinent")
- `limit` (query, integer, default=100, max=500): Maximum results to return

**Response**:
```json
[
  {
    "match_id": 789,
    "cv_id": 123,
    "cv_resource_id": "uuid",
    "cv_category": "Développeur Fullstack",
    "jd_id": 456,
    "jd_resource_id": "uuid",
    "jd_title": "Développeur Backend",
    "category_match_score": 0.93,
    "matching_competences_global": 0.85,
    "matching_seniorite": 1.0,
    "matching_secteur": 0.60,
    "score_global": 0.87,
    "recommendation": "Go",
    "passed_prefilter": true,
    "created_at": "2025-11-30T14:00:00Z"
  }
]
```

---

#### 18. Get Match Details
```
GET /api/matches/{match_id}
```

**Parameters**:
- `match_id` (path, integer, required): Match identifier

**Response**:
```json
{
  "match_id": 789,
  "created_at": "2025-11-30T14:00:00Z",
  "cv": {
    "id": 123,
    "resource_id": "uuid",
    "category_specific": "Développeur Fullstack",
    "category_global": "Développeur Fullstack",
    "seniorite": "Senior",
    "annee_experience": 8
  },
  "job_description": {
    "id": 456,
    "resource_id": "uuid",
    "category_specific": "Développeur Backend",
    "category_global": "Développeur Backend",
    "seniorite_souhaitee": "Senior"
  },
  "scores": {
    "category_match_score": 0.93,
    "matching_competences_principales": 0.85,
    "matching_competences_peripheriques": 0.70,
    "matching_competences_global": 0.80,
    "matching_seniorite": 1.0,
    "matching_secteur": 0.60,
    "score_global": 0.87
  },
  "equations": {
    "equation_calcul_categorie": "Detailed calculation...",
    "equation_calcul_competences_principales": "Detailed calculation...",
    "equation_calcul_competences_peripheriques": "Detailed calculation...",
    "equation_calcul_competences": "Detailed calculation...",
    "equation_calcul_seniorite": "Detailed calculation...",
    "equation_calcul_secteur": "Detailed calculation...",
    "equation_calcul_score_global": "Detailed calculation..."
  },
  "recommendation": "Go",
  "commentaire": "Detailed analysis...",
  "passed_prefilter": true,
  "categorie_specifique_candidat": "Développeur Fullstack"
}
```

**Error Responses**:
- `404`: Match not found

---

## ⚠️ Important Notes

### File Uploads
- Content-Type: `multipart/form-data`
- Supported formats: PDF, DOCX, TXT
- File size limit: ~10MB (check with backend team)

### JSON Body Parameters
For endpoints that accept `raw_text`:
- ✅ Send as JSON object: `{"raw_text": "text content here"}`
- ❌ Do NOT send as raw string
- ❌ Do NOT manually build JSON strings

### Query Parameters
- All query parameters are optional unless marked as required
- Boolean parameters accept: `true`, `false`, `1`, `0`

### Response Codes

| Code | Meaning | Description |
|------|---------|-------------|
| 200 | Success | Request completed successfully |
| 201 | Created | Resource created successfully |
| 404 | Not Found | CV, JD, or Match not found |
| 422 | Validation Error | Invalid request parameters |
| 500 | Server Error | Internal server error |

### Error Response Format
```json
{
  "detail": "Error message describing what went wrong"
}
```

---

## 🎯 Matching Score Fields

All matching endpoints return these scores:

- **category_match_score** (0.0-1.0): Job category similarity
- **matching_competences_principales** (0.0-1.0): Main skills match
- **matching_competences_peripheriques** (0.0-1.0): Secondary skills match
- **matching_competences_global** (0.0-1.0): Combined skills score
- **matching_seniorite** (0.0-1.0): Seniority level match
- **matching_secteur** (0.0-1.0): Industry sector match
- **score_global** (0.0-1.0): Overall weighted score
- **recommendation**: "Go" | "À challenger" | "Non pertinent"
- **passed_prefilter** (boolean): If category match >= 0.5

---

## 📊 Recommendation Values

- **"Go"**: Strong match, proceed to interview
- **"À challenger"**: Moderate match, worth discussing
- **"Non pertinent"**: Poor match, not recommended

---

## 🔗 Resources

- **Interactive API Docs**: http://localhost:8000/docs (Swagger UI)
- **API Reference**: http://localhost:8000/redoc
- **Base URL** (dev): http://localhost:8000

For production deployment, use the production base URL provided by the backend team.
