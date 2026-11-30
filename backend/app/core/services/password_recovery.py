import asyncio
import smtplib
from email.message import EmailMessage
from typing import Protocol

from app.config import Settings


class PasswordRecoveryDelivery(Protocol):
    async def send_reset(self, email: str, reset_url: str) -> bool: ...


class SMTPPasswordRecoveryDelivery:
    """Deliver recovery links through configured SMTP without blocking the event loop."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def send_reset(self, email: str, reset_url: str) -> bool:
        if self._settings.smtp_host is None or self._settings.smtp_from_email is None:
            return False
        try:
            await asyncio.to_thread(self._send, email, reset_url)
        except (OSError, smtplib.SMTPException):
            return False
        return True

    def _send(self, email: str, reset_url: str) -> None:
        smtp_host = self._settings.smtp_host
        if smtp_host is None:
            return
        message = EmailMessage()
        message["Subject"] = "Reset your ProjectBridge password"
        message["From"] = self._settings.smtp_from_email
        message["To"] = email
        message.set_content(
            "A password reset was requested for your ProjectBridge account.\n\n"
            f"Open this link within 30 minutes:\n{reset_url}\n\n"
            "If you did not request this, you can ignore this message."
        )
        with smtplib.SMTP(
            smtp_host,
            self._settings.smtp_port,
            timeout=10,
        ) as smtp:
            if self._settings.smtp_starttls:
                smtp.starttls()
            if self._settings.smtp_username is not None:
                smtp.login(
                    self._settings.smtp_username,
                    self._settings.smtp_password.get_secret_value()
                    if self._settings.smtp_password is not None
                    else "",
                )
            smtp.send_message(message)
