# ai/src/agents/recruiter/api/schemas/match.py
from typing import Optional, List
from pydantic import BaseModel, Field


class MatchScore(BaseModel):
    """ Match score details for a CV-JD pair """
    jd_id: int
    jd_title: Optional[str] = None
    category_match_score: Optional[float] = None
    matching_competences_principales: Optional[float] = None
    matching_competences_peripheriques: Optional[float] = None
    matching_competences_global: Optional[float] = None
    matching_seniorite: Optional[float] = None
    matching_secteur: Optional[float] = None
    score_global: Optional[float] = None
    recommendation: Optional[str] = None
    commentaire: Optional[str] = None
    passed_prefilter: bool

    class Config:
        from_attributes = True


class CVMatchResponse(BaseModel):
    """ Response for CV → Opportunities matching """
    cv_id: int
    cv_resource_id: str
    total_opportunities_analyzed: int
    total_matches_found: int
    matches: List[MatchScore] = Field(..., description="List of matches sorted by score_global (descending)")


class ProfileMatchScore(BaseModel):
    """ Match score details for a JD-CV pair (from JD perspective) """
    cv_id: int
    cv_resource_id: Optional[str] = None
    cv_category: Optional[str] = None
    cv_file_path: Optional[str] = Field(None, description="Path to CV file for download")
    category_match_score: Optional[float] = None
    matching_competences_principales: Optional[float] = None
    matching_competences_peripheriques: Optional[float] = None
    matching_competences_global: Optional[float] = None
    matching_seniorite: Optional[float] = None
    matching_secteur: Optional[float] = None
    score_global: Optional[float] = None
    recommendation: Optional[str] = None
    commentaire: Optional[str] = None
    passed_prefilter: bool

    class Config:
        from_attributes = True


class JDMatchResponse(BaseModel):
    """ Response for JD → Profiles matching """
    jd_id: int
    jd_resource_id: str
    total_profiles_analyzed: int
    total_matches_found: int
    matches: List[ProfileMatchScore] = Field(..., description="List of profile matches sorted by score_global (descending)")