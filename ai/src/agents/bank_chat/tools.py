import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from .config import SMTP_SERVER, SMTP_PORT, SMTP_EMAIL, SMTP_PASSWORD


def email_tool(to: str, subject: str, body: str):
    """
    Send a real email using Outlook / Office365 SMTP.
    """
    print("\n📧 REAL EMAIL TOOL EXECUTION")
    print(f"Connecting to {SMTP_SERVER}:{SMTP_PORT} as {SMTP_EMAIL}")

    msg = MIMEMultipart()
    msg["From"] = SMTP_EMAIL
    msg["To"] = to
    msg["Subject"] = subject
    msg.attach(MIMEText(body, "plain"))

    try:
        with smtplib.SMTP(SMTP_SERVER, int(SMTP_PORT)) as server:
            server.starttls()  # secure connection
            server.login(SMTP_EMAIL, SMTP_PASSWORD)
            server.send_message(msg)

        print("✔ Email sent successfully.")
        return {"status": "success", "sent_to": to, "subject": subject}

    except Exception as e:
        print("❌ Failed to send email:", e)
        return {"status": "error", "error": str(e)}
