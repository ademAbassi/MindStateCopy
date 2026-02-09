// C:\Users\Sidaoui Manel\Documents\GitHub\app\ui\src\components\Specialized\Recruiter\types.ts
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

// Job Description Types
export interface JobDescriptionSummary {
  id: number;
  resource_id: string;
  filename?: string;
  category_specific?: string;
  category_global?: string;
  seniorite_souhaitee?: string;
  stack_principal?: string;
  created_at: string;
}

export interface JobDescriptionDetail {
  id: number;
  resource_id: string;
  file_path: string;
  raw_text: string;
  category_specific?: string;
  category_global?: string;
  stack_principal?: string;
  competences_principales?: any[];
  competences_peripheriques?: any[];
  seniorite_souhaitee?: string;
  secteurs_cibles?: any[];
  created_at: string;
}

export interface JobDescriptionListResponse {
  job_descriptions: JobDescriptionSummary[];
  total: number;
}

export interface ProfileMatchScore {
  cv_id: number;
  cv_resource_id?: string;
  cv_category?: string;
  cv_file_path?: string; 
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

export interface JDMatchResponse {
  jd_id: number;
  jd_resource_id: string;
  total_profiles_analyzed: number;
  total_matches_found: number;
  matches: ProfileMatchScore[];
}

// Match History Types
export interface MatchSummary {
  match_id: number;
  cv_id: number;
  cv_resource_id: string;
  cv_category?: string;
  jd_id: number;
  jd_resource_id: string;
  jd_title?: string;
  category_match_score?: number;
  matching_competences_global?: number;
  matching_seniorite?: number;
  matching_secteur?: number;
  score_global?: number;
  recommendation?: string;
  passed_prefilter?: boolean;
  created_at: string;
}

export interface MatchDetail {
  match_id: number;
  created_at: string;
  cv: {
    id: number;
    resource_id: string;
    category_specific?: string;
    category_global?: string;
    seniorite?: string;
    annee_experience?: number;
  };
  job_description: {
    id: number;
    resource_id: string;
    category_specific?: string;
    category_global?: string;
    seniorite_souhaitee?: string;
  };
  scores: {
    category_match_score?: number;
    matching_competences_principales?: number;
    matching_competences_peripheriques?: number;
    matching_competences_global?: number;
    matching_seniorite?: number;
    matching_secteur?: number;
    score_global?: number;
  };
  equations?: {
    equation_calcul_categorie?: string;
    equation_calcul_competences_principales?: string;
    equation_calcul_competences_peripheriques?: string;
    equation_calcul_competences?: string;
    equation_calcul_seniorite?: string;
    equation_calcul_secteur?: string;
    equation_calcul_score_global?: string;
  };
  recommendation?: string;
  commentaire?: string;
}

export type MatchDetailEnriched = MatchDetail & {
  cv_full?: CVDetail;
  job_description_full?: JobDescriptionDetail;
};