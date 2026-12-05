"""
database.py
-----------
Handles SQLite database connections and schema initialization.
Automatically creates tables and triggers initial data seeding on first run.
"""

import os
import sqlite3

# Store expenses.db inside the backend/ folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "expenses.db")


def get_db_connection():
    """
    Create and return a SQLite connection with:
    - row_factory = sqlite3.Row so columns can be accessed by name (like dicts)
    - foreign_keys = ON so relational constraints are enforced
    """
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    """
    Create all required tables if they do not exist,
    then run the seed script if the database is empty.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    # 1. Users table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Users (
            User_ID INTEGER PRIMARY KEY AUTOINCREMENT,
            Full_Name TEXT NOT NULL,
            Email TEXT NOT NULL UNIQUE,
            Password TEXT NOT NULL,
            Role TEXT NOT NULL CHECK (Role IN ('Admin', 'Manager', 'User')),
            Is_Active INTEGER NOT NULL DEFAULT 1 CHECK (Is_Active IN (0, 1)),
            Created_At TEXT NOT NULL DEFAULT (datetime('now'))
        );
    """)

    # 2. Expenses table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Expenses (
            Expense_ID INTEGER PRIMARY KEY AUTOINCREMENT,
            User_ID INTEGER NOT NULL,
            Expense_Date TEXT NOT NULL,
            Amount REAL NOT NULL CHECK (Amount > 0),
            Category TEXT NOT NULL CHECK (
                Category IN ('Travel', 'Food', 'Accommodation', 'Office Supplies', 'Other')
            ),
            Description TEXT NOT NULL,
            Status TEXT NOT NULL DEFAULT 'Pending' CHECK (
                Status IN ('Pending', 'Approved', 'Rejected')
            ),
            Created_At TEXT NOT NULL DEFAULT (datetime('now')),
            Updated_At TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (User_ID) REFERENCES Users(User_ID) ON DELETE CASCADE
        );
    """)

    # 3. Approval_History table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Approval_History (
            History_ID INTEGER PRIMARY KEY AUTOINCREMENT,
            Expense_ID INTEGER NOT NULL,
            Manager_ID INTEGER NOT NULL,
            Previous_Status TEXT NOT NULL,
            New_Status TEXT NOT NULL CHECK (New_Status IN ('Approved', 'Rejected')),
            Manager_Remarks TEXT NOT NULL,
            Action_Date TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (Expense_ID) REFERENCES Expenses(Expense_ID) ON DELETE CASCADE,
            FOREIGN KEY (Manager_ID) REFERENCES Users(User_ID)
        );
    """)

    conn.commit()
    conn.close()

    # Automatically populate sample data on first initialization
    from seed_data import seed_database
    seed_database()
