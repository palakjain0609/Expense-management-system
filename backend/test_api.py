"""Quick verification script for database seeding and REST API endpoints."""

import app as backend_app
from database import get_db_connection, init_db


def run_tests():
    # Verify idempotent init_db()
    init_db()
    conn = get_db_connection()
    users = conn.execute("SELECT Role, COUNT(*) as c FROM Users GROUP BY Role").fetchall()
    expenses = conn.execute("SELECT COUNT(*) FROM Expenses").fetchone()[0]
    history = conn.execute("SELECT COUNT(*) FROM Approval_History").fetchone()[0]
    processed = conn.execute(
        "SELECT COUNT(*) FROM Expenses WHERE Status IN ('Approved', 'Rejected')"
    ).fetchone()[0]
    conn.close()

    print("Users by role:", {r["Role"]: r["c"] for r in users})
    print(f"Expenses: {expenses}, Processed: {processed}, History: {history}")
    assert expenses == 220, f"Expected 220 expenses, got {expenses}"
    assert processed == history, f"Mismatch between processed ({processed}) and history ({history})"

    client = backend_app.app.test_client()
    assert client.get("/api/health").status_code == 200

    # Login as Admin, Manager, User
    admin_tok = client.post(
        "/api/auth/login", json={"email": "admin@company.com", "password": "Admin@123"}
    ).get_json()["token"]
    mgr_tok = client.post(
        "/api/auth/login", json={"email": "manager1@company.com", "password": "Manager@123"}
    ).get_json()["token"]
    usr_tok = client.post(
        "/api/auth/login", json={"email": "user1@company.com", "password": "User@123"}
    ).get_json()["token"]

    # RBAC checks
    assert client.get("/api/users", headers={"Authorization": f"Bearer {usr_tok}"}).status_code == 403
    assert client.get("/api/dashboard/admin", headers={"Authorization": f"Bearer {admin_tok}"}).status_code == 200

    # User create, update, delete pending expense
    res = client.post(
        "/api/expenses",
        headers={"Authorization": f"Bearer {usr_tok}"},
        json={
            "expense_date": "2026-12-01",
            "amount": 45.50,
            "category": "Food",
            "description": "API test lunch",
        },
    )
    assert res.status_code == 201
    eid = res.get_json()["expense"]["Expense_ID"]

    assert (
        client.put(
            f"/api/expenses/{eid}",
            headers={"Authorization": f"Bearer {usr_tok}"},
            json={
                "expense_date": "2026-12-01",
                "amount": 50.00,
                "category": "Food",
                "description": "API test lunch updated",
            },
        ).status_code
        == 200
    )

    assert (
        client.delete(
            f"/api/expenses/{eid}", headers={"Authorization": f"Bearer {usr_tok}"}
        ).status_code
        == 200
    )

    # Manager cannot approve own expense
    mgr_res = client.post(
        "/api/expenses",
        headers={"Authorization": f"Bearer {mgr_tok}"},
        json={
            "expense_date": "2026-12-01",
            "amount": 25.00,
            "category": "Travel",
            "description": "Mgr cab",
        },
    )
    mgr_eid = mgr_res.get_json()["expense"]["Expense_ID"]
    assert (
        client.post(
            f"/api/expenses/{mgr_eid}/approve",
            headers={"Authorization": f"Bearer {mgr_tok}"},
            json={"remarks": "Self"},
        ).status_code
        == 400
    )
    assert (
        client.delete(
            f"/api/expenses/{mgr_eid}", headers={"Authorization": f"Bearer {mgr_tok}"}
        ).status_code
        == 200
    )

    print("ALL BACKEND API TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
