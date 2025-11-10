# ai/src/agents/recruiter/services/document_service.py
from typing import Optional
from sqlalchemy.orm import Session
from ai.src.agents.recruiter.db.models import CV, JobDescription
from ai.src.agents.recruiter.services.file_handler import file_handler
from ai.src.utils.text_extraction import extract_text
from ai.src.agents.recruiter.utils.logger import log


class DocumentService:
    """Handle document operations for CVs and Job Descriptions."""

    @staticmethod
    def create_cv(file, db: Session) -> CV:
        """ Create a CV record: save file, extract text, store in DBc """
        try:
            file_path = file_handler.save_uploaded_file(file, "cv")
            log.info(f"CV file saved: {file_path}")

            raw_text = extract_text(file_path)
            log.info(f"Text extracted from CV: {len(raw_text)} characters")

            cv = CV(file_path=file_path, raw_text=raw_text)
            db.add(cv)
            db.commit()
            db.refresh(cv)

            log.info(f"CV created with ID: {cv.id}")
            return cv

        except Exception as e:
            db.rollback()
            log.error(f"Failed to create CV: {e}")
            raise Exception(f"Failed to create CV: {e}")

    @staticmethod
    def create_jd(file, db: Session) -> JobDescription:
        """ Create a Job Description record: save file, extract text, store in DB """
        try:
            file_path = file_handler.save_uploaded_file(file, "jd")
            log.info(f"JD file saved: {file_path}")

            raw_text = extract_text(file_path)
            log.info(f"Text extracted from JD: {len(raw_text)} characters")

            jd = JobDescription(file_path=file_path, raw_text=raw_text)
            db.add(jd)
            db.commit()
            db.refresh(jd)

            log.info(f"Job Description created with ID: {jd.id}")
            return jd

        except Exception as e:
            db.rollback()
            log.error(f"Failed to create Job Description: {e}")
            raise Exception(f"Failed to create Job Description: {e}")

    @staticmethod
    def get_cv(cv_id, db) -> Optional[CV]:
        """ Get CV by ID """
        cv = db.query(CV).filter(CV.id == cv_id).first()
        if cv:
            log.info(f"CV retrieved: {cv_id}")
        else:
            log.warning(f"CV not found: {cv_id}")
        return cv

    @staticmethod
    def get_jd(jd_id, db) -> Optional[JobDescription]:
        """ Get Job Description by ID"""
        jd = db.query(JobDescription).filter(JobDescription.id == jd_id).first()
        if jd:
            log.info(f"Job Description retrieved: {jd_id}")
        else:
            log.warning(f"Job Description not found: {jd_id}")
        return jd

    @staticmethod
    def get_all_cvs(db: Session, limit: Optional[int] = None) -> list[type[CV]]:
        """ Get all CVs """
        query = db.query(CV).order_by(CV.created_at.desc())
        if limit:
            query = query.limit(limit)
        cvs = query.all()
        log.info(f"Retrieved {len(cvs)} CVs")
        return cvs

    @staticmethod
    def get_all_jds(db: Session, limit: Optional[int] = None) ->list[type[JobDescription]]:
        """ Get all Job Descriptions """
        query = db.query(JobDescription).order_by(JobDescription.created_at.desc())
        if limit:
            query = query.limit(limit)
        jds = query.all()
        log.info(f"Retrieved {len(jds)} Job Descriptions")
        return jds

    def delete_cv(self, cv_id: int, db: Session) -> bool:
        """ Delete CV and its file """
        cv = self.get_cv(cv_id, db)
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

    def delete_jd(self, jd_id: int, db: Session) -> bool:
        """ Delete Job Description and its file """
        jd = self.get_jd(jd_id, db)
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