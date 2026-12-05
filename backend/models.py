"""
models.py
---------
Database query helpers for Users, Expenses, Approval_History, and Dashboard statistics.
All SQL uses parameterized queries (?) to prevent SQL injection.
"""

from datetime import datetime
from werkzeug.security import generate_password_hash
from database import get_db_connection


def row_to_dict(row):
    """Convert a sqlite3.Row object to a plain Python dictionary."""
    return dict(row) if row is not None else None


# ---------------------------------------------------------------------------
# USER QUERIES
# ---------------------------------------------------------------------------

def get_user_by_email(email):
    conn = get_db_connection()
    row = conn.execute(
        "SELECT * FROM Users WHERE LOWER(Email) = LOWER(?)", (email,)
    ).fetchone()
    conn.close()
    return row_to_dict(row)


def get_user_by_id(user_id):
    conn = get_db_connection()
    row = conn.execute(
        """
        SELECT User_ID, Full_Name, Email, Role, Is_Active, Created_At
        FROM Users
        WHERE User_ID = ?
        """,
        (user_id,),
    ).fetchone()
    conn.close()
    return row_to_dict(row)


def get_all_users():
    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT User_ID, Full_Name, Email, Role, Is_Active, Created_At
        FROM Users
        ORDER BY User_ID ASC
        """
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


def create_user(full_name, email, password, role):
    conn = get_db_connection()
    hashed_pw = generate_password_hash(password)
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO Users (Full_Name, Email, Password, Role, Is_Active)
        VALUES (?, ?, ?, ?, 1)
        """,
        (full_name.strip(), email.strip().lower(), hashed_pw, role),
    )
    user_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return get_user_by_id(user_id)


def update_user(user_id, full_name, email, role, password=None):
    conn = get_db_connection()
    if password:
        hashed_pw = generate_password_hash(password)
        conn.execute(
            """
            UPDATE Users
            SET Full_Name = ?, Email = ?, Role = ?, Password = ?
            WHERE User_ID = ?
            """,
            (full_name.strip(), email.strip().lower(), role, hashed_pw, user_id),
        )
    else:
        conn.execute(
            """
            UPDATE Users
            SET Full_Name = ?, Email = ?, Role = ?
            WHERE User_ID = ?
            """,
            (full_name.strip(), email.strip().lower(), role, user_id),
        )
    conn.commit()
    conn.close()
    return get_user_by_id(user_id)


def set_user_active_status(user_id, is_active):
    conn = get_db_connection()
    conn.execute(
        "UPDATE Users SET Is_Active = ? WHERE User_ID = ?",
        (1 if is_active else 0, user_id),
    )
    conn.commit()
    conn.close()
    return get_user_by_id(user_id)


# ---------------------------------------------------------------------------
# EXPENSE QUERIES
# ---------------------------------------------------------------------------

def create_expense(user_id, expense_date, amount, category, description):
    conn = get_db_connection()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO Expenses (
            User_ID, Expense_Date, Amount, Category, Description, Status, Created_At, Updated_At
        )
        VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?)
        """,
        (user_id, expense_date, float(amount), category, description.strip(), now_str, now_str),
    )
    expense_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return get_expense_by_id(expense_id)


def get_expense_by_id(expense_id):
    conn = get_db_connection()
    row = conn.execute(
        """
        SELECT
            e.*,
            u.Full_Name AS Employee_Name,
            u.Email AS Employee_Email,
            u.Role AS Employee_Role,
            ah.Manager_Remarks,
            ah.Action_Date,
            m.Full_Name AS Reviewed_By
        FROM Expenses e
        JOIN Users u ON e.User_ID = u.User_ID
        LEFT JOIN Approval_History ah ON ah.History_ID = (
            SELECT MAX(History_ID) FROM Approval_History WHERE Expense_ID = e.Expense_ID
        )
        LEFT JOIN Users m ON ah.Manager_ID = m.User_ID
        WHERE e.Expense_ID = ?
        """,
        (expense_id,),
    ).fetchone()
    conn.close()
    return row_to_dict(row)


def get_expenses(current_user, filters=None):
    """
    Fetch expenses scoped by the caller's role and optional query filters:
    - User: only their own expenses
    - Manager: all expenses (or optionally filtered; frontend/backend enforces self-approval rule)
    - Admin: all expenses
    """
    filters = filters or {}
    conn = get_db_connection()

    query = """
        SELECT
            e.*,
            u.Full_Name AS Employee_Name,
            u.Email AS Employee_Email,
            u.Role AS Employee_Role,
            ah.Manager_Remarks,
            ah.Action_Date,
            m.Full_Name AS Reviewed_By
        FROM Expenses e
        JOIN Users u ON e.User_ID = u.User_ID
        LEFT JOIN Approval_History ah ON ah.History_ID = (
            SELECT MAX(History_ID) FROM Approval_History WHERE Expense_ID = e.Expense_ID
        )
        LEFT JOIN Users m ON ah.Manager_ID = m.User_ID
        WHERE 1 = 1
    """
    params = []

    if current_user["Role"] == "User":
        query += " AND e.User_ID = ?"
        params.append(current_user["User_ID"])

    if filters.get("employee_id"):
        query += " AND e.User_ID = ?"
        params.append(int(filters["employee_id"]))

    if filters.get("category"):
        query += " AND e.Category = ?"
        params.append(filters["category"])

    if filters.get("status"):
        query += " AND e.Status = ?"
        params.append(filters["status"])

    if filters.get("date_from"):
        query += " AND e.Expense_Date >= ?"
        params.append(filters["date_from"])

    if filters.get("date_to"):
        query += " AND e.Expense_Date <= ?"
        params.append(filters["date_to"])

    if filters.get("search"):
        search_term = f"%{filters['search'].strip()}%"
        query += " AND (e.Description LIKE ? OR u.Full_Name LIKE ? OR e.Category LIKE ?)"
        params.extend([search_term, search_term, search_term])

    query += " ORDER BY e.Expense_Date DESC, e.Expense_ID DESC"

    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


def update_expense(expense_id, expense_date, amount, category, description):
    conn = get_db_connection()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        """
        UPDATE Expenses
        SET Expense_Date = ?, Amount = ?, Category = ?, Description = ?, Updated_At = ?
        WHERE Expense_ID = ?
        """,
        (expense_date, float(amount), category, description.strip(), now_str, expense_id),
    )
    conn.commit()
    conn.close()
    return get_expense_by_id(expense_id)


def delete_expense(expense_id):
    conn = get_db_connection()
    conn.execute("DELETE FROM Expenses WHERE Expense_ID = ?", (expense_id,))
    conn.commit()
    conn.close()


# ---------------------------------------------------------------------------
# APPROVAL QUERIES
# ---------------------------------------------------------------------------

def process_expense_decision(expense_id, manager_id, new_status, remarks):
    """Update expense status and insert an audit record into Approval_History."""
    conn = get_db_connection()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    expense = conn.execute(
        "SELECT * FROM Expenses WHERE Expense_ID = ?", (expense_id,)
    ).fetchone()

    if not expense:
        conn.close()
        return None, "Expense not found."

    if expense["User_ID"] == manager_id:
        conn.close()
        return None, "Managers cannot approve or reject their own expense requests."

    if expense["Status"] != "Pending":
        conn.close()
        return None, "Already processed requests cannot be approved or rejected again."

    previous_status = expense["Status"]

    conn.execute(
        """
        UPDATE Expenses
        SET Status = ?, Updated_At = ?
        WHERE Expense_ID = ?
        """,
        (new_status, now_str, expense_id),
    )

    conn.execute(
        """
        INSERT INTO Approval_History (
            Expense_ID, Manager_ID, Previous_Status, New_Status, Manager_Remarks, Action_Date
        )
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (expense_id, manager_id, previous_status, new_status, remarks.strip(), now_str),
    )

    conn.commit()
    conn.close()
    return get_expense_by_id(expense_id), None


def get_approval_history(current_user):
    conn = get_db_connection()
    query = """
        SELECT
            ah.*,
            e.Expense_Date,
            e.Amount,
            e.Category,
            e.Description,
            emp.Full_Name AS Employee_Name,
            mgr.Full_Name AS Manager_Name
        FROM Approval_History ah
        JOIN Expenses e ON ah.Expense_ID = e.Expense_ID
        JOIN Users emp ON e.User_ID = emp.User_ID
        JOIN Users mgr ON ah.Manager_ID = mgr.User_ID
        WHERE 1 = 1
    """
    params = []
    if current_user["Role"] == "User":
        query += " AND e.User_ID = ?"
        params.append(current_user["User_ID"])

    query += " ORDER BY ah.Action_Date DESC, ah.History_ID DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


# ---------------------------------------------------------------------------
# DASHBOARD STATISTICS
# ---------------------------------------------------------------------------

def _get_expense_summary(where_clause="", params=()):
    conn = get_db_connection()
    row = conn.execute(
        f"""
        SELECT
            COUNT(*) AS total_requests,
            COALESCE(SUM(Amount), 0) AS total_amount,
            SUM(CASE WHEN Status = 'Pending' THEN 1 ELSE 0 END) AS pending_requests,
            COALESCE(SUM(CASE WHEN Status = 'Pending' THEN Amount ELSE 0 END), 0) AS pending_amount,
            SUM(CASE WHEN Status = 'Approved' THEN 1 ELSE 0 END) AS approved_requests,
            COALESCE(SUM(CASE WHEN Status = 'Approved' THEN Amount ELSE 0 END), 0) AS approved_amount,
            SUM(CASE WHEN Status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_requests,
            COALESCE(SUM(CASE WHEN Status = 'Rejected' THEN Amount ELSE 0 END), 0) AS rejected_amount
        FROM Expenses
        {where_clause}
        """,
        params,
    ).fetchone()
    conn.close()
    data = row_to_dict(row)
    # Ensure integer counts are 0 instead of None when table is empty
    for key in ("total_requests", "pending_requests", "approved_requests", "rejected_requests"):
        data[key] = data[key] or 0
    for key in ("total_amount", "pending_amount", "approved_amount", "rejected_amount"):
        data[key] = round(float(data[key] or 0), 2)
    return data


def get_admin_dashboard_stats():
    summary = _get_expense_summary()
    conn = get_db_connection()

    user_counts = conn.execute(
        """
        SELECT
            COUNT(*) AS total_users,
            SUM(CASE WHEN Is_Active = 1 THEN 1 ELSE 0 END) AS active_users
        FROM Users
        """
    ).fetchone()

    recent_activities = conn.execute(
        """
        SELECT
            'Approval' AS activity_type,
            ah.Action_Date AS timestamp,
            mgr.Full_Name || ' ' || LOWER(ah.New_Status) || ' ' || emp.Full_Name || '''s ₹' ||
                PRINTF('%.2f', e.Amount) || ' ' || e.Category || ' request' AS message,
            ah.New_Status AS status
        FROM Approval_History ah
        JOIN Expenses e ON ah.Expense_ID = e.Expense_ID
        JOIN Users emp ON e.User_ID = emp.User_ID
        JOIN Users mgr ON ah.Manager_ID = mgr.User_ID

        UNION ALL

        SELECT
            'Submission' AS activity_type,
            e.Created_At AS timestamp,
            emp.Full_Name || ' submitted a ₹' || PRINTF('%.2f', e.Amount) || ' ' ||
                e.Category || ' request' AS message,
            e.Status AS status
        FROM Expenses e
        JOIN Users emp ON e.User_ID = emp.User_ID

        ORDER BY timestamp DESC
        LIMIT 10
        """
    ).fetchall()

    conn.close()
    summary["total_users"] = user_counts["total_users"] or 0
    summary["active_users"] = user_counts["active_users"] or 0
    summary["recent_activities"] = [row_to_dict(r) for r in recent_activities]
    return summary


def get_manager_dashboard_stats(manager_id):
    # Managers review other employees' requests (cannot approve their own)
    return _get_expense_summary("WHERE User_ID != ?", (manager_id,))


def get_user_dashboard_stats(user_id):
    return _get_expense_summary("WHERE User_ID = ?", (user_id,))
