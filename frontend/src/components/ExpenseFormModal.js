import React, { useState, useEffect } from "react";

const CATEGORIES = ["Travel", "Food", "Accommodation", "Office Supplies", "Other"];

/**
 * ExpenseFormModal
 * Modal form for creating a new expense or editing an existing Pending expense.
 */
export default function ExpenseFormModal({
  isOpen,
  initialExpense,
  onClose,
  onSubmit,
  submitting,
}) {
  const [expenseDate, setExpenseDate] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Travel");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialExpense) {
      setExpenseDate(initialExpense.Expense_Date || "");
      setAmount(String(initialExpense.Amount || ""));
      setCategory(initialExpense.Category || "Travel");
      setDescription(initialExpense.Description || "");
    } else {
      const today = new Date().toISOString().split("T")[0];
      setExpenseDate(today);
      setAmount("");
      setCategory("Travel");
      setDescription("");
    }
    setError("");
  }, [initialExpense, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    if (!expenseDate || !amount || !category || !description.trim()) {
      setError("Please fill in all required fields.");
      return;
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setError("Expense amount must be a positive number greater than 0.");
      return;
    }

    onSubmit({
      expense_date: expenseDate,
      amount: numericAmount,
      category,
      description: description.trim(),
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h3>{initialExpense ? "Edit Expense Request" : "Submit New Expense"}</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}

            <div className="form-row">
              <div className="form-group">
                <label>Expense Date *</label>
                <input
                  type="date"
                  className="form-control"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="form-control"
                  placeholder="e.g. 1250.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Category *</label>
              <select
                className="form-control"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Description / Remarks *</label>
              <textarea
                rows="3"
                className="form-control"
                placeholder="Describe the business purpose of this expense..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? "Saving..."
                : initialExpense
                ? "Update Expense"
                : "Submit Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
