from collections.abc import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


def _make_engine(database_url: str):
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    eng = create_engine(database_url, connect_args=connect_args, future=True)

    if database_url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return eng


engine = _make_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    """Base declarative class for SQLAlchemy 2.0 models."""


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


DEFAULT_CATEGORIES = [
    ("food_dining", "Food & Dining", "wants", "#f97316"),
    ("groceries", "Groceries", "needs", "#10b981"),
    ("transport", "Transport", "needs", "#3b82f6"),
    ("utilities", "Utilities & Bills", "needs", "#06b6d4"),
    ("subscriptions", "Subscriptions", "wants", "#8b5cf6"),
    ("shopping", "Shopping", "wants", "#ec4899"),
    ("health", "Health & Medical", "needs", "#14b8a6"),
    ("housing", "Housing & Rent", "needs", "#6366f1"),
    ("education", "Education", "savings", "#0ea5e9"),
    ("income", "Income", "income", "#22c55e"),
    ("uncategorized", "Uncategorized", "wants", "#64748b"),
]


def seed_defaults(db: Session) -> None:
    """Ensure default local user and system categories exist."""
    from app.models import Category, User

    user = db.get(User, settings.default_user_id)
    if user is None:
        user = User(
            id=settings.default_user_id,
            email="local@clearledger.app",
            currency=settings.default_currency,
            salary_cycle_day=1,
        )
        db.add(user)
        db.flush()

    existing_slugs = {
        row[0]
        for row in db.query(Category.slug).filter(Category.user_id.is_(None)).all()
    }
    for slug, name, group_type, color_hex in DEFAULT_CATEGORIES:
        if slug not in existing_slugs:
            db.add(
                Category(
                    user_id=None,
                    slug=slug,
                    name=name,
                    group_type=group_type,
                    color_hex=color_hex,
                )
            )
    db.commit()


def init_db() -> None:
    """Create tables and seed system defaults."""
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_defaults(db)
