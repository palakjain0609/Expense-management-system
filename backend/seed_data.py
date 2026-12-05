"""
seed_data.py
------------
Populates SQLite with realistic synthetic sample data on first run:
- 1 Admin account
- 2 Manager accounts
- 8 User (Employee) accounts
- 220 Expense records across categories, dates, amounts, and statuses
- Approval_History records for all Approved and Rejected expenses

Idempotent: checks if Users already exist so restarts never duplicate data.
"""

import random
from datetime import datetime, timedelta
from werkzeug.security import generate_password_hash
from database import get_db_connection


CATEGORIES = ["Travel", "Food", "Accommodation", "Office Supplies", "Other"]

# Each item maps (description, min_inr, max_inr, step_inr)
EXPENSE_TEMPLATES = {
    "Travel": [
        ("Client site visit cab fare (Uber/Ola)", 280, 850, 10),
        ("Domestic flight ticket for project kickoff", 4200, 9800, 50),
        ("Train ticket (AC Chair Car) for regional office meeting", 650, 2400, 10),
        ("Airport shuttle and parking charges", 250, 750, 10),
        ("Fuel reimbursement for client travel", 500, 2200, 50),
        ("Local metro and bus pass for fieldwork", 120, 400, 10),
    ],
    "Food": [
        ("Client lunch meeting at business cafe", 650, 2400, 10),
        ("Team working dinner during release week", 1200, 3800, 50),
        ("Breakfast during outstation business trip", 180, 450, 10),
        ("Coffee and refreshments for vendor workshop", 300, 950, 10),
        ("Meals during two-day training conference", 800, 1800, 50),
    ],
    "Accommodation": [
        ("Two-night hotel stay for client onboarding", 5600, 11000, 100),
        ("Business hotel booking for annual summit", 3200, 6800, 100),
        ("Overnight lodging for regional audit", 2200, 4500, 100),
        ("Extended stay accommodation for site deployment", 7500, 14500, 100),
    ],
    "Office Supplies": [
        ("Printer ink cartridges and A4 paper reams", 850, 2600, 50),
        ("Ergonomic wireless mouse and keyboard", 1200, 3200, 50),
        ("Notebooks, pens, and whiteboard markers", 250, 850, 10),
        ("USB-C hub and HDMI adapter for conference room", 950, 2400, 50),
        ("Desk organizer and filing folders", 350, 1100, 10),
    ],
    "Other": [
        ("Courier charges for signed client contracts", 150, 600, 10),
        ("Software license renewal for design utility", 1500, 4500, 100),
        ("Mobile data top-up for field travel", 299, 799, 100),
        ("Printing and binding of project proposal", 300, 1200, 50),
        ("Conference registration pass", 1500, 5000, 100),
    ],
}

APPROVAL_REMARKS = [
    "Verified GST invoice and business purpose. Approved.",
    "Within department travel policy limits.",
    "Approved as per client project budget.",
    "Valid business expense. Processed for reimbursement.",
    "Confirmed with project lead. Approved.",
]

REJECTION_REMARKS = [
    "Missing itemized GST receipt. Please resubmit with full bill.",
    "Expense exceeds per-diem policy limit without prior approval.",
    "Duplicate submission for the same date and description.",
    "Personal expense items cannot be reimbursed.",
    "Insufficient description of business purpose.",
]


def seed_database():
    """Insert initial users, 220 expenses, and approval history if database is empty."""
    conn = get_db_connection()
    cursor = conn.cursor()

    existing_users = cursor.execute("SELECT COUNT(*) FROM Users").fetchone()[0]
    if existing_users > 0:
        conn.close()
        return

    # Use a fixed random seed so sample data is realistic and reproducible
    rng = random.Random(42)

    # 1. Create 1 Admin, 2 Managers, and 8 Users (11 accounts total)
    users_to_create = [
        ("Alex Morgan", "admin@company.com", "Admin@123", "Admin"),
        ("Priya Sharma", "manager1@company.com", "Manager@123", "Manager"),
        ("David Chen", "manager2@company.com", "Manager@123", "Manager"),
        ("Rohan Verma", "user1@company.com", "User@123", "User"),
        ("Emily Carter", "user2@company.com", "User@123", "User"),
        ("Arjun Nair", "user3@company.com", "User@123", "User"),
        ("Sofia Martinez", "user4@company.com", "User@123", "User"),
        ("Liam O'Connor", "user5@company.com", "User@123", "User"),
        ("Neha Patel", "user6@company.com", "User@123", "User"),
        ("Noah Kim", "user7@company.com", "User@123", "User"),
        ("Hannah Brooks", "user8@company.com", "User@123", "User"),
    ]

    for full_name, email, plain_pw, role in users_to_create:
        hashed_pw = generate_password_hash(plain_pw)
        cursor.execute(
            """
            INSERT INTO Users (Full_Name, Email, Password, Role, Is_Active)
            VALUES (?, ?, ?, ?, 1)
            """,
            (full_name, email, hashed_pw, role),
        )

    # Fetch created user IDs grouped by role
    rows = cursor.execute("SELECT User_ID, Role FROM Users").fetchall()
    employee_ids = [r["User_ID"] for r in rows if r["Role"] == "User"]
    manager_ids = [r["User_ID"] for r in rows if r["Role"] == "Manager"]

    # 2. Generate 220 realistic expense records over the past 120 days
    today = datetime.now().date()
    statuses = ["Pending", "Approved", "Rejected"]
    status_weights = [0.30, 0.50, 0.20]  # ~66 Pending, ~110 Approved, ~44 Rejected

    total_expenses = 220
    for idx in range(total_expenses):
        # Distribute most expenses among the 8 employees, and a few for managers
        if idx < 200:
            owner_id = employee_ids[idx % len(employee_ids)]
        else:
            owner_id = manager_ids[idx % len(manager_ids)]

        days_ago = rng.randint(1, 120)
        expense_date = (today - timedelta(days=days_ago)).isoformat()

        category = rng.choice(CATEGORIES)
        description, min_amt, max_amt, step = rng.choice(EXPENSE_TEMPLATES[category])
        amount = float(rng.randrange(min_amt, max_amt + 1, step))
        status = rng.choices(statuses, weights=status_weights, k=1)[0]

        created_dt = (
            datetime.combine(today - timedelta(days=days_ago), datetime.min.time())
            + timedelta(hours=rng.randint(9, 18), minutes=rng.randint(0, 59))
        )
        created_str = created_dt.strftime("%Y-%m-%d %H:%M:%S")

        if status == "Pending":
            updated_str = created_str
        else:
            action_dt = created_dt + timedelta(days=rng.randint(1, 4), hours=rng.randint(1, 5))
            if action_dt.date() > today:
                action_dt = datetime.combine(today, datetime.min.time()) + timedelta(hours=10)
            updated_str = action_dt.strftime("%Y-%m-%d %H:%M:%S")

        cursor.execute(
            """
            INSERT INTO Expenses (
                User_ID, Expense_Date, Amount, Category, Description, Status, Created_At, Updated_At
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (owner_id, expense_date, amount, category, description, status, created_str, updated_str),
        )
        expense_id = cursor.lastrowid

        # 3. Create Approval_History for every Approved or Rejected expense
        if status in ("Approved", "Rejected"):
            # Ensure a manager never approves/rejects their own expense
            eligible_managers = [m_id for m_id in manager_ids if m_id != owner_id]
            reviewer_id = rng.choice(eligible_managers)
            remarks = (
                rng.choice(APPROVAL_REMARKS)
                if status == "Approved"
                else rng.choice(REJECTION_REMARKS)
            )
            cursor.execute(
                """
                INSERT INTO Approval_History (
                    Expense_ID, Manager_ID, Previous_Status, New_Status, Manager_Remarks, Action_Date
                )
                VALUES (?, ?, 'Pending', ?, ?, ?)
                """,
                (expense_id, reviewer_id, status, remarks, updated_str),
            )

    conn.commit()
    conn.close()
    print("Database seeded successfully with 11 users and 220 expense records.")


if __name__ == "__main__":
    from database import init_db
    init_db()
