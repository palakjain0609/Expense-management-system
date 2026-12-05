"""
app.py
------
Main Flask application exposing REST APIs for:
- Authentication (login, logout, current user)
- User Management (Admin)
- Expense Management (CRUD + filtering)
- Approval Management (Manager approve/reject + history)
- Role-based Dashboard Statistics
"""

import os
from functools import wraps
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from werkzeug.security import check_password_hash

from database import init_db
import models

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-expense-secret-key-change-in-prod")

# Allow requests from the React dev server (http://localhost:3000)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Token serializer (valid for 24 hours)
serializer = URLSafeTimedSerializer(app.config["SECRET_KEY"])
TOKEN_MAX_AGE_SECONDS = 86400
REVOKED_TOKENS = set()

VALID_ROLES = {"Admin", "Manager", "User"}
VALID_CATEGORIES = {"Travel", "Food", "Accommodation", "Office Supplies", "Other"}


# ---------------------------------------------------------------------------
# AUTHENTICATION & AUTHORIZATION HELPERS
# ---------------------------------------------------------------------------

def generate_auth_token(user_id):
    return serializer.dumps({"user_id": user_id})


def verify_auth_token(token):
    if token in REVOKED_TOKENS:
        return None
    try:
        data = serializer.loads(token, max_age=TOKEN_MAX_AGE_SECONDS)
        return data.get("user_id")
    except (BadSignature, SignatureExpired):
        return None


def login_required(fn):
    """Decorator that verifies the Bearer token and loads g.current_user."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Authentication required."}), 401

        token = auth_header.split(" ", 1)[1].strip()
        user_id = verify_auth_token(token)
        if not user_id:
            return jsonify({"error": "Invalid or expired session token."}), 401

        user = models.get_user_by_id(user_id)
        if not user:
            return jsonify({"error": "User account not found."}), 401

        if not user["Is_Active"]:
            return jsonify({"error": "Your account has been deactivated. Contact Admin."}), 403

        g.current_user = user
        g.auth_token = token
        return fn(*args, **kwargs)

    return wrapper


def role_required(*allowed_roles):
    """Decorator that restricts an endpoint to specific user roles."""
    def decorator(fn):
        @wraps(fn)
        @login_required
        def wrapper(*args, **kwargs):
            if g.current_user["Role"] not in allowed_roles:
                return jsonify({"error": "Access denied. Insufficient permissions."}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


# ---------------------------------------------------------------------------
# HEALTH CHECK
# ---------------------------------------------------------------------------

@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "message": "Expense Management API is running"}), 200


# ---------------------------------------------------------------------------
# AUTHENTICATION ROUTES
# ---------------------------------------------------------------------------

@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = models.get_user_by_email(email)
    if not user or not check_password_hash(user["Password"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    if not user["Is_Active"]:
        return jsonify({"error": "Your account is deactivated. Please contact an administrator."}), 403

    token = generate_auth_token(user["User_ID"])
    safe_user = {
        "User_ID": user["User_ID"],
        "Full_Name": user["Full_Name"],
        "Email": user["Email"],
        "Role": user["Role"],
        "Is_Active": user["Is_Active"],
        "Created_At": user["Created_At"],
    }
    return jsonify({"token": token, "user": safe_user}), 200


@app.route("/api/auth/logout", methods=["POST"])
@login_required
def logout():
    REVOKED_TOKENS.add(g.auth_token)
    return jsonify({"message": "Logged out successfully."}), 200


@app.route("/api/auth/me", methods=["GET"])
@login_required
def get_current_user():
    return jsonify({"user": g.current_user}), 200


# ---------------------------------------------------------------------------
# USER MANAGEMENT ROUTES (ADMIN)
# ---------------------------------------------------------------------------

@app.route("/api/users", methods=["GET"])
@role_required("Admin")
def list_users():
    users = models.get_all_users()
    return jsonify({"users": users}), 200


@app.route("/api/employees", methods=["GET"])
@role_required("Admin", "Manager")
def list_employees_for_filter():
    """Returns basic user list for dropdown filters on Admin and Manager dashboards."""
    users = models.get_all_users()
    employees = [
        {"User_ID": u["User_ID"], "Full_Name": u["Full_Name"], "Role": u["Role"]}
        for u in users
    ]
    return jsonify({"employees": employees}), 200


@app.route("/api/users", methods=["POST"])
@role_required("Admin")
def create_user():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = data.get("role") or "User"

    if not full_name or not email or not password:
        return jsonify({"error": "Full name, email, and password are required."}), 400

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    if role not in VALID_ROLES:
        return jsonify({"error": "Invalid role. Must be Admin, Manager, or User."}), 400

    if models.get_user_by_email(email):
        return jsonify({"error": "An account with this email already exists."}), 409

    user = models.create_user(full_name, email, password, role)
    return jsonify({"message": "User created successfully.", "user": user}), 201


@app.route("/api/users/<int:user_id>", methods=["PUT"])
@role_required("Admin")
def update_user(user_id):
    existing = models.get_user_by_id(user_id)
    if not existing:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    role = data.get("role") or existing["Role"]
    password = data.get("password") or None

    if not full_name or not email:
        return jsonify({"error": "Full name and email are required."}), 400

    if role not in VALID_ROLES:
        return jsonify({"error": "Invalid role. Must be Admin, Manager, or User."}), 400

    if password and len(password) < 6:
        return jsonify({"error": "New password must be at least 6 characters long."}), 400

    email_owner = models.get_user_by_email(email)
    if email_owner and email_owner["User_ID"] != user_id:
        return jsonify({"error": "Another user already uses this email."}), 409

    updated = models.update_user(user_id, full_name, email, role, password)
    return jsonify({"message": "User updated successfully.", "user": updated}), 200


@app.route("/api/users/<int:user_id>/status", methods=["PATCH"])
@role_required("Admin")
def toggle_user_status(user_id):
    existing = models.get_user_by_id(user_id)
    if not existing:
        return jsonify({"error": "User not found."}), 404

    if user_id == g.current_user["User_ID"]:
        return jsonify({"error": "You cannot deactivate your own admin account."}), 400

    data = request.get_json(silent=True) or {}
    if "is_active" not in data:
        return jsonify({"error": "is_active field is required."}), 400

    updated = models.set_user_active_status(user_id, bool(data["is_active"]))
    status_text = "activated" if updated["Is_Active"] else "deactivated"
    return jsonify({"message": f"User {status_text} successfully.", "user": updated}), 200


# ---------------------------------------------------------------------------
# EXPENSE MANAGEMENT ROUTES
# ---------------------------------------------------------------------------

def _validate_expense_payload(data):
    expense_date = (data.get("expense_date") or "").strip()
    category = (data.get("category") or "").strip()
    description = (data.get("description") or "").strip()
    raw_amount = data.get("amount")

    if not expense_date or raw_amount is None or raw_amount == "" or not category or not description:
        return None, "Date, amount, category, and description are all required."

    try:
        amount = float(raw_amount)
    except (TypeError, ValueError):
        return None, "Amount must be a valid number."

    if amount <= 0:
        return None, "Expense amount must be greater than zero."

    if category not in VALID_CATEGORIES:
        return None, "Invalid expense category."

    return {
        "expense_date": expense_date,
        "amount": round(amount, 2),
        "category": category,
        "description": description,
    }, None


@app.route("/api/expenses", methods=["POST"])
@login_required
def create_expense():
    data = request.get_json(silent=True) or {}
    parsed, error = _validate_expense_payload(data)
    if error:
        return jsonify({"error": error}), 400

    expense = models.create_expense(
        g.current_user["User_ID"],
        parsed["expense_date"],
        parsed["amount"],
        parsed["category"],
        parsed["description"],
    )
    return jsonify({"message": "Expense request submitted successfully.", "expense": expense}), 201


@app.route("/api/expenses", methods=["GET"])
@login_required
def get_expenses():
    filters = {
        "employee_id": request.args.get("employee_id"),
        "category": request.args.get("category"),
        "status": request.args.get("status"),
        "date_from": request.args.get("date_from"),
        "date_to": request.args.get("date_to"),
        "search": request.args.get("search"),
    }
    expenses = models.get_expenses(g.current_user, filters)
    return jsonify({"expenses": expenses}), 200


@app.route("/api/expenses/<int:expense_id>", methods=["GET"])
@login_required
def get_expense(expense_id):
    expense = models.get_expense_by_id(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found."}), 404

    if g.current_user["Role"] == "User" and expense["User_ID"] != g.current_user["User_ID"]:
        return jsonify({"error": "Access denied."}), 403

    return jsonify({"expense": expense}), 200


@app.route("/api/expenses/<int:expense_id>", methods=["PUT"])
@login_required
def update_expense(expense_id):
    expense = models.get_expense_by_id(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found."}), 404

    if expense["User_ID"] != g.current_user["User_ID"]:
        return jsonify({"error": "You can only edit your own expense requests."}), 403

    if expense["Status"] != "Pending":
        return jsonify({"error": "Only pending expense requests can be edited."}), 400

    data = request.get_json(silent=True) or {}
    parsed, error = _validate_expense_payload(data)
    if error:
        return jsonify({"error": error}), 400

    updated = models.update_expense(
        expense_id,
        parsed["expense_date"],
        parsed["amount"],
        parsed["category"],
        parsed["description"],
    )
    return jsonify({"message": "Expense request updated successfully.", "expense": updated}), 200


@app.route("/api/expenses/<int:expense_id>", methods=["DELETE"])
@login_required
def delete_expense(expense_id):
    expense = models.get_expense_by_id(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found."}), 404

    if expense["User_ID"] != g.current_user["User_ID"]:
        return jsonify({"error": "You can only delete your own expense requests."}), 403

    if expense["Status"] != "Pending":
        return jsonify({"error": "Only pending expense requests can be deleted."}), 400

    models.delete_expense(expense_id)
    return jsonify({"message": "Expense request deleted successfully."}), 200


# ---------------------------------------------------------------------------
# APPROVAL MANAGEMENT ROUTES (MANAGER)
# ---------------------------------------------------------------------------

@app.route("/api/expenses/<int:expense_id>/approve", methods=["POST"])
@role_required("Manager")
def approve_expense(expense_id):
    data = request.get_json(silent=True) or {}
    remarks = (data.get("remarks") or "").strip()
    if not remarks:
        return jsonify({"error": "Manager remarks are required when approving a request."}), 400

    updated, error = models.process_expense_decision(
        expense_id, g.current_user["User_ID"], "Approved", remarks
    )
    if error:
        status_code = 404 if error == "Expense not found." else 400
        return jsonify({"error": error}), status_code

    return jsonify({"message": "Expense request approved.", "expense": updated}), 200


@app.route("/api/expenses/<int:expense_id>/reject", methods=["POST"])
@role_required("Manager")
def reject_expense(expense_id):
    data = request.get_json(silent=True) or {}
    remarks = (data.get("remarks") or "").strip()
    if not remarks:
        return jsonify({"error": "Manager remarks are required when rejecting a request."}), 400

    updated, error = models.process_expense_decision(
        expense_id, g.current_user["User_ID"], "Rejected", remarks
    )
    if error:
        status_code = 404 if error == "Expense not found." else 400
        return jsonify({"error": error}), status_code

    return jsonify({"message": "Expense request rejected.", "expense": updated}), 200


@app.route("/api/approvals/history", methods=["GET"])
@login_required
def approval_history():
    history = models.get_approval_history(g.current_user)
    return jsonify({"history": history}), 200


# ---------------------------------------------------------------------------
# DASHBOARD STATISTICS ROUTES
# ---------------------------------------------------------------------------

@app.route("/api/dashboard/admin", methods=["GET"])
@role_required("Admin")
def admin_dashboard():
    stats = models.get_admin_dashboard_stats()
    return jsonify(stats), 200


@app.route("/api/dashboard/manager", methods=["GET"])
@role_required("Manager")
def manager_dashboard():
    stats = models.get_manager_dashboard_stats(g.current_user["User_ID"])
    return jsonify(stats), 200


@app.route("/api/dashboard/user", methods=["GET"])
@login_required
def user_dashboard():
    stats = models.get_user_dashboard_stats(g.current_user["User_ID"])
    return jsonify(stats), 200


# Initialize DB and seed sample data on startup
init_db()

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
