import os
import sqlite3
import pandas as pd

# Database path
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "expenses.db")

# Connect to database
connection = sqlite3.connect(DB_PATH)

# Fetch expense data
query = """
SELECT
    e.Expense_ID,
    u.Full_Name,
    e.Expense_Date,
    e.Amount,
    e.Category,
    e.Description,
    e.Status,
    e.Created_At,
    e.Updated_At
FROM Expenses e
JOIN Users u
ON e.User_ID = u.User_ID
"""

# Load into Pandas DataFrame
df = pd.read_sql_query(query, connection)

# Export to CSV
csv_path = os.path.join(BASE_DIR, "expenses_data.csv")
df.to_csv(csv_path, index=False)

print("CSV file created successfully!")
print("Location:", csv_path)
print("Total records:", len(df))

connection.close()