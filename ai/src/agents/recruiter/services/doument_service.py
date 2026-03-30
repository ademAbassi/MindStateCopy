# ai/src/agents/recruiter/services/document_service.py
import os
import tempfile
import uuid
from typing import Optional
from sqlalchemy.orm import Session
from ..db.models import CV, JobDescription
from ..services.cv_categorization import CVCategorizationService
from ..services.file_handler import file_handler
from ..services.llm_service import LLMService
from ..services.opportunity_normalization import OpportunityNormalization
from ..utils.logger import log
from ai.src.clients.object.minio_storage import download_file
from ai.src.utils.text_extraction import extract_text


class DocumentService:
    """Handle document operations for CVs and Job Descriptions."""

    @staticmethod
    def create_cv(file, db: Session, user_id: str, categorize: bool = True) -> CV:
        """ Create a CV record: save file, extract text, optionally categorize, store in DB """
        try:
            # Save to MinIO
            object_name = file_handler.save_uploaded_file(file, "cv")
            log.info(f"CV file saved to MinIO: {object_name}")

            # Download it temporarily for text extraction
            tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
            os.close(tmp_fd)  # ✅ close the file descriptor so MinIO can write to it
            download_file(object_name, tmp_path)

            # Extract raw text from local temp file
            raw_text = extract_text(tmp_path)
            log.info(f"Text extracted from CV: {len(raw_text)} characters")

            # Clean up local temp file
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

            # Create DB record
            cv = CV(file_path=object_name, raw_text=raw_text, user_id=user_id)
            db.add(cv)
            db.commit()
            db.refresh(cv)

            if categorize:
                llm_service = LLMService()
                categorization_service = CVCategorizationService(llm_service)

                # Get analysis from categorization service (no DB persistence)
                analysis = categorization_service.categorize(raw_text, cv.resource_id)

                # Apply analysis to CV
                cv.analysis_json = analysis
                cv.email = analysis.get("email")
                cv.name = analysis.get("name")
                cv.phone = analysis.get("phone")
                cv.category_specific = analysis.get("catégorie_spécifique")
                cv.category_global = analysis.get("catégorie_globale")
                cv.stack_principal = analysis.get("stack_principal")
                cv.competences_principales = analysis.get("compétences_principales")
                cv.competences_peripheriques = analysis.get("compétences_périphériques")
                cv.experiences_precedentes = analysis.get("expériences_précédentes")
                cv.fraicheur_competences = analysis.get("fraicheur_compétences")
                cv.seniorite = analysis.get("séniorité")
                cv.annee_experience = analysis.get("année_expérience")
                cv.secteur_experience = analysis.get("secteur_experience")
                cv.langues = analysis.get("langues")
                cv.diplomes_formations_certificats = analysis.get("diplomes_formations_certificats")

                # Commit updated CV
                db.commit()
                db.refresh(cv)
                log.info(f"CV {cv.id} categorized successfully")

            log.info(f"CV created with ID: {cv.id} (categorized={categorize})")
            return cv

        except Exception as e:
            db.rollback()
            log.error(f"Failed to create CV: {e}")
            raise Exception(f"Failed to create CV: {e}")

    @staticmethod
    def create_jd(file, db: Session, user_id: str, normalize: bool = True) -> JobDescription:
        """ Create a Job Description record: save file, extract text, optionally normalize, store in DB """
        try:
            # Save to MinIO
            object_name = file_handler.save_uploaded_file(file, "jd")
            log.info(f"CV file saved to MinIO: {object_name}")

            # Download it temporarily for text extraction
            tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
            os.close(tmp_fd)  # ✅ close the file descriptor so MinIO can write to it
            download_file(object_name, tmp_path)

            # Extract raw text from local temp file
            raw_text = extract_text(tmp_path)
            log.info(f"Text extracted from CV: {len(raw_text)} characters")

            # Clean up local temp file
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

            jd = JobDescription(file_path=object_name, raw_text=raw_text, user_id=user_id)
            db.add(jd)
            db.commit()
            db.refresh(jd)

            if normalize:
                llm_service = LLMService()
                normalization_service = OpportunityNormalization(llm_service)

                analysis = normalization_service.normalize(raw_text, jd.resource_id)

                # Apply analysis to JD
                jd.analysis_json = analysis
                jd.category_specific = analysis.get("catégorie_spécifique")
                jd.category_global = analysis.get("catégorie_globale")
                jd.stack_principal = analysis.get("stack_principal")
                jd.competences_principales = analysis.get("compétences_principales")
                jd.competences_peripheriques = analysis.get("compétences_périphériques")
                jd.seniorite_souhaitee = analysis.get("séniorité_souhaitée")
                jd.secteurs_cibles = analysis.get("secteurs_ciblés")

                # Commit updated JD
                db.commit()
                db.refresh(jd)
                log.info(f"JD {jd.id} normalized successfully")

            log.info(f"Job Description created with ID: {jd.id}")
            return jd

        except Exception as e:
            db.rollback()
            log.error(f"Failed to create Job Description: {e}")
            raise Exception(f"Failed to create Job Description: {e}")

    @staticmethod
    def create_jd_from_text(raw_text: str, db: Session, user_id: str, normalize: bool = True) -> JobDescription:
        """ Create a Job Description directly from text (no file upload needed) """
        try:
            resource_id = str(uuid.uuid4())

            # Create file_path based on resource_id (no actual file, just a reference)
            file_path = f"jds/{resource_id}.txt"

            # Step 1: Create JD record WITH file_path (required by DB constraint)
            jd = JobDescription(
                resource_id=resource_id,
                file_path=file_path,
                raw_text=raw_text,
                user_id=user_id
            )
            db.add(jd)
            db.commit()
            db.refresh(jd)

            if normalize:
                llm_service = LLMService()
                normalization_service = OpportunityNormalization(llm_service)

                analysis = normalization_service.normalize(raw_text, jd.resource_id)

                # Apply analysis to JD
                jd.analysis_json = analysis
                jd.category_specific = analysis.get("catégorie_spécifique")
                jd.category_global = analysis.get("catégorie_globale")
                jd.stack_principal = analysis.get("stack_principal")
                jd.competences_principales = analysis.get("compétences_principales")
                jd.competences_peripheriques = analysis.get("compétences_périphériques")
                jd.seniorite_souhaitee = analysis.get("séniorité_souhaitée")
                jd.secteurs_cibles = analysis.get("secteurs_ciblés")

                # Commit updated JD
                db.commit()
                db.refresh(jd)
                log.info(f"JD {jd.id} normalized successfully")

            log.info(f"Job Description created from text with ID: {jd.id} (normalized={normalize})")
            return jd

        except Exception as e:
            db.rollback()
            log.error(f"Failed to create Job Description from text: {e}")
            raise Exception(f"Failed to create Job Description from text: {e}")

    @staticmethod
    def get_cv(cv_id, db, user_id: str) -> Optional[CV]:
        """ Get CV by ID scoped to the requesting user """
        cv = db.query(CV).filter(CV.id == cv_id, CV.user_id == user_id).first()
        if cv:
            log.info(f"CV retrieved: {cv_id}")
        else:
            log.warning(f"CV not found or not owned by user: {cv_id}")
        return cv

    @staticmethod
    def get_jd(jd_id, db, user_id: str) -> Optional[JobDescription]:
        """ Get Job Description by ID scoped to the requesting user """
        jd = db.query(JobDescription).filter(JobDescription.id == jd_id, JobDescription.user_id == user_id).first()
        if jd:
            log.info(f"Job Description retrieved: {jd_id}")
        else:
            log.warning(f"Job Description not found or not owned by user: {jd_id}")
        return jd

    @staticmethod
    def get_all_cvs(db: Session, user_id: str, limit: Optional[int] = None) -> list[type[CV]]:
        """ Get all CVs scoped to the requesting user """
        query = db.query(CV).filter(CV.user_id == user_id).order_by(CV.created_at.desc())
        if limit:
            query = query.limit(limit)
        cvs = query.all()
        log.info(f"Retrieved {len(cvs)} CVs for user {user_id}")
        return cvs

    @staticmethod
    def get_all_jds(db: Session, user_id: str, limit: Optional[int] = None) -> list[type[JobDescription]]:
        """ Get all Job Descriptions scoped to the requesting user """
        query = db.query(JobDescription).filter(JobDescription.user_id == user_id).order_by(JobDescription.created_at.desc())
        if limit:
            query = query.limit(limit)
        jds = query.all()
        log.info(f"Retrieved {len(jds)} Job Descriptions for user {user_id}")
        return jds

    def delete_cv(self, cv_id: int, db: Session, user_id: str) -> bool:
        """ Delete CV and its file from MinIO — only if owned by user """
        cv = self.get_cv(cv_id, db, user_id)
        if not cv:
            return False

        try:
            file_handler.delete_file(cv.file_path)
            db.delete(cv)
            db.commit()
            log.info(f"CV deleted: {cv_id}")
            return True

        except Exception as e:
            db.rollback()
            log.error(f"Failed to delete CV: {e}")
            raise Exception(f"Failed to delete CV: {e}")

    def delete_jd(self, jd_id: int, db: Session, user_id: str) -> bool:
        """ Delete Job Description and its file from MinIO — only if owned by user """
        jd = self.get_jd(jd_id, db, user_id)
        if not jd:
            return False

        try:
            file_handler.delete_file(jd.file_path)
            db.delete(jd)
            db.commit()
            log.info(f"Job Description deleted: {jd_id}")
            return True

        except Exception as e:
            db.rollback()
            log.error(f"Failed to delete Job Description: {e}")
            raise Exception(f"Failed to delete Job Description: {e}")


document_service = DocumentService()