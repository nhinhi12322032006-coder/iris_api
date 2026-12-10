"""Cấu hình cơ sở dữ liệu Iris cho Neon PostgreSQL và chạy thử cục bộ."""

import os

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker


database_url = make_url(
    os.environ.get("DATABASE_URL")
    or os.environ.get("IRIS_TEST_DATABASE_URL")
    or "sqlite:///./iris-test.sqlite3"
)

backend = database_url.get_backend_name()
if backend in {"postgres", "postgresql"}:
    database_url = database_url.set(drivername="postgresql+psycopg")
    if "sslmode" not in database_url.query:
        database_url = database_url.update_query_dict({"sslmode": "require"})
elif backend != "sqlite":
    raise ValueError("Cơ sở dữ liệu Iris phải dùng PostgreSQL hoặc SQLite.")

engine = create_engine(database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
