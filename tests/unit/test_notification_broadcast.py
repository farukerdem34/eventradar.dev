"""Tests for NotificationService.broadcast_message."""
import pytest
from unittest.mock import Mock, patch
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.models.subscriber import Subscriber
from app.services.notification_service import NotificationService
from app.schemas.subscriber import BroadcastRequest
from app.core.database import Base


@pytest.fixture
def db_session():
    """Create an in-memory SQLite database for testing."""
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = Session(engine)
    yield session
    session.close()


@pytest.fixture
def notification_service(db_session):
    """Create a NotificationService instance."""
    return NotificationService(db_session)


def test_broadcast_to_all_channels(db_session, notification_service):
    """Broadcast to 'all' should send to all active confirmed subscribers."""
    # Create test subscribers
    email_sub = Subscriber(
        contact_info="test@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
    )
    telegram_sub = Subscriber(
        contact_info="123456",
        channel="telegram",
        is_active=True,
        confirmed=True,
    )
    inactive_sub = Subscriber(
        contact_info="inactive@example.com",
        channel="email",
        is_active=False,
        confirmed=True,
    )
    unconfirmed_sub = Subscriber(
        contact_info="unconfirmed@example.com",
        channel="email",
        is_active=True,
        confirmed=False,
    )

    db_session.add_all([email_sub, telegram_sub, inactive_sub, unconfirmed_sub])
    db_session.commit()

    # Mock email and telegram sending
    with patch.object(notification_service, '_send_email') as mock_email, \
         patch.object(notification_service, '_send_telegram') as mock_telegram:

        request = BroadcastRequest(
            message="Test message",
            target_channel="all",
        )
        result = notification_service.broadcast_message(request)

        # Should send to 2 subscribers (active + confirmed)
        assert result["recipient_count"] == 2
        assert result["failed_count"] == 0
        assert mock_email.call_count == 1
        assert mock_telegram.call_count == 1


def test_broadcast_to_email_only(db_session, notification_service):
    """Broadcast to 'email' should only send to email subscribers."""
    email_sub = Subscriber(
        contact_info="test@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
    )
    telegram_sub = Subscriber(
        contact_info="123456",
        channel="telegram",
        is_active=True,
        confirmed=True,
    )

    db_session.add_all([email_sub, telegram_sub])
    db_session.commit()

    with patch.object(notification_service, '_send_email') as mock_email, \
         patch.object(notification_service, '_send_telegram') as mock_telegram:

        request = BroadcastRequest(
            message="Test message",
            target_channel="email",
        )
        result = notification_service.broadcast_message(request)

        assert result["recipient_count"] == 1
        assert mock_email.call_count == 1
        assert mock_telegram.call_count == 0


def test_broadcast_with_interest_filter(db_session, notification_service):
    """Broadcast with target_interest should only send to matching subscribers."""
    hackathon_sub = Subscriber(
        contact_info="hackathon@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
        interests=["hackathon", "workshop"],
    )
    workshop_sub = Subscriber(
        contact_info="workshop@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
        interests=["workshop"],
    )

    db_session.add_all([hackathon_sub, workshop_sub])
    db_session.commit()

    with patch.object(notification_service, '_send_email') as mock_email:
        request = BroadcastRequest(
            message="Test message",
            target_channel="all",
            target_interest="hackathon",
        )
        result = notification_service.broadcast_message(request)

        # Only hackathon_sub should receive
        assert result["recipient_count"] == 1
        assert mock_email.call_count == 1
        assert mock_email.call_args[0][0] == "hackathon@example.com"


def test_broadcast_handles_send_failure(db_session, notification_service):
    """Broadcast should continue on individual send failures."""
    sub1 = Subscriber(
        contact_info="good@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
    )
    sub2 = Subscriber(
        contact_info="bad@example.com",
        channel="email",
        is_active=True,
        confirmed=True,
    )

    db_session.add_all([sub1, sub2])
    db_session.commit()

    def mock_send_email(to, subject, body, unsubscribe_token=None):
        if to == "bad@example.com":
            raise RuntimeError("SMTP error")
        return True

    with patch.object(notification_service, '_send_email', side_effect=mock_send_email):
        request = BroadcastRequest(
            message="Test message",
            target_channel="all",
        )
        result = notification_service.broadcast_message(request)

        assert result["recipient_count"] == 1
        assert result["failed_count"] == 1
