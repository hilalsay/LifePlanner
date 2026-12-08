"""Outgoing email over SMTP. Without SMTP_HOST, messages are logged instead (dev)."""
import logging
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import quote

from app.config import settings

log = logging.getLogger(__name__)

_VERIFY_TEXT = {
    "en": (
        "Confirm your Life Planner email",
        "Hi,\n\nConfirm your email address to finish creating your Life Planner account:\n\n"
        "{link}\n\nThe link expires in {hours} hours. If you didn't sign up, you can ignore this email.\n",
    ),
    "tr": (
        "Life Planner e-posta adresini doğrula",
        "Merhaba,\n\nLife Planner hesabını oluşturmayı tamamlamak için e-posta adresini doğrula:\n\n"
        "{link}\n\nBağlantı {hours} saat içinde geçersiz olur. Kaydolan sen değilsen bu e-postayı yok sayabilirsin.\n",
    ),
}


def smtp_configured() -> bool:
    return bool(settings.smtp_host and settings.smtp_from)


def send_email(to: str, subject: str, body: str) -> None:
    if not smtp_configured():
        log.warning("SMTP not configured; email to %s not sent.\nSubject: %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        if settings.smtp_port == 465:
            with smtplib.SMTP_SSL(settings.smtp_host, 465, context=ssl.create_default_context(), timeout=15) as s:
                if settings.smtp_username:
                    s.login(settings.smtp_username, settings.smtp_password)
                s.send_message(msg)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as s:
                s.starttls(context=ssl.create_default_context())
                if settings.smtp_username:
                    s.login(settings.smtp_username, settings.smtp_password)
                s.send_message(msg)
    except Exception:
        log.exception("Failed to send email to %s", to)


def send_verification_email(to: str, token: str, lang: str = "en") -> None:
    subject, template = _VERIFY_TEXT.get(lang, _VERIFY_TEXT["en"])
    link = f"{settings.frontend_url.rstrip('/')}/verify-email?token={quote(token)}"
    body = template.format(link=link, hours=settings.email_verify_expire_hours)
    send_email(to, subject, body)
