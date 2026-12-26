"""Usage: python -m app.scripts.make_admin user@example.com"""
import sys

from sqlalchemy import select

from ..database import SessionLocal
from ..models import User

if len(sys.argv) != 2:
    sys.exit(__doc__)
with SessionLocal() as db:
    user = db.scalar(select(User).where(User.email == sys.argv[1].lower()))
    if not user:
        sys.exit("No such user")
    user.role = "admin"
    db.commit()
    print(f"{user.email} is now an admin")
