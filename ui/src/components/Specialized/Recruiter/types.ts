export interface CVSummary {
  id: number;
  resource_id: string;
  filename?: string;
  category_specific?: string;
  category_global?: string;
  seniorite?: string;
  annee_experience?: number;
  created_at: string;
}

export interface CVDetail {
  id: number;
  resource_id: string;
  file_path?: string;
  raw_text: string;
  category_specific?: string;
  category_global?: string;
  stack_principal?: string;
  competences_principales?: any[];
  competences_peripheriques?: any[];
  experiences_precedentes?: any[];
  seniorite?: string;
  annee_experience?: number;
  secteur_experience?: any[];
  langues?: any[];
  diplomes_formations_certificats?: any[];
  fraicheur_competences?: string;
  created_at: string;
}

export interface CVListResponse {
  cvs: CVSummary[];
  total: number;
}

export interface MatchScore {
  jd_id: number;
  jd_title?: string;
  category_match_score?: number;
  matching_competences_principales?: string[];
  matching_competences_peripheriques?: string[];
  matching_competences_global?: string[];
  matching_seniorite?: boolean;
  matching_secteur?: string[];
  score_global?: number;
  recommendation?: string;
  commentaire?: string;
  passed_prefilter?: boolean;
}

export interface CVMatchResponse {
  cv_id: number;
  cv_resource_id: string;
  total_opportunities_analyzed: number;
  total_matches_found: number;
  matches: MatchScore[];
}