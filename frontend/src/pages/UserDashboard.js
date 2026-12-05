import React, { useState, useEffect, useCallback } from "react";
import SidebarLayout from "../components/SidebarLayout";
import StatusBadge from "../components/StatusBadge";
import ExpenseFilters from "../components/ExpenseFilters";
import ExpenseFormModal from "../components/ExpenseFormModal";
import {
  formatINR,
  getUserDashboard,
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
} from "../services/api";

const EMPTY_FILTERS = {
  search: "",
  category: "",
  status: "",
  date_from: "",
  date_to: "",
};

/**
 * UserDashboard
 * Personal dashboard for Employees:
 * - View KPI counts & amounts
 * - Submit new expense requests
 * - Track status & view manager remarks
 * - Edit or delete Pending requests
 */
export default function UserDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, expRes] = await Promise.all([
        getUserDashboard(),
        getExpenses(filters),
      ]);
      setStats(statsRes);
      setExpenses(expRes.expenses || []);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenCreate = () => {
    setEditingExpense(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (expense) => {
    setEditingExpense(expense);
    setModalOpen(true);
  };

  const handleSaveExpense = async (payload) => {
    setSubmitting(true);
    setError("");
    setSuccessMsg("");
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.Expense_ID, payload);
        setSuccessMsg("Expense request updated successfully.");
      } else {
        await createExpense(payload);
        setSuccessMsg("Expense request submitted successfully.");
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not save expense.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (expense) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete this ${formatINR(
        expense.Amount
      )} (${expense.Category}) request?`
    );
    if (!confirmed) return;

    setError("");
    setSuccessMsg("");
    try {
      await deleteExpense(expense.Expense_ID);
      setSuccessMsg("Pending expense request deleted.");
      await loadData();
    } catch (err) {
      setError(err.message || "Could not delete expense.");
    }
  };

  const navItems = [
    { key: "overview", label: "My Dashboard" },
    { key: "requests", label: "My Expense Requests" },
  ];

  return (
    <SidebarLayout
      user={user}
      title="Employee Dashboard"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={onLogout}
    >
      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      {stats && (
        <div className="kpi-grid">
          <div className="kpi-card total">
            <div className="kpi-label">Total Requests</div>
            <div className="kpi-value">{stats.total_requests}</div>
            <div className="kpi-sub">{formatINR(stats.total_amount)}</div>
          </div>
          <div className="kpi-card pending">
            <div className="kpi-label">Pending Requests</div>
            <div className="kpi-value">{stats.pending_requests}</div>
            <div className="kpi-sub">{formatINR(stats.pending_amount)}</div>
          </div>
          <div className="kpi-card approved">
            <div className="kpi-label">Approved Requests</div>
            <div className="kpi-value">{stats.approved_requests}</div>
            <div className="kpi-sub">{formatINR(stats.approved_amount)}</div>
          </div>
          <div className="kpi-card rejected">
            <div className="kpi-label">Rejected Requests</div>
            <div className="kpi-value">{stats.rejected_requests}</div>
            <div className="kpi-sub">{formatINR(stats.rejected_amount)}</div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <h2>
            {activeTab === "overview"
              ? "My Expense Requests"
              : "All Submitted Requests"}
          </h2>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenCreate}
          >
            + Submit New Expense
          </button>
        </div>

        <ExpenseFilters
          filters={filters}
          onChange={setFilters}
          onReset={() => setFilters(EMPTY_FILTERS)}
        />

        {loading ? (
          <div className="empty-state">Loading your expenses...</div>
        ) : expenses.length === 0 ? (
          <div className="empty-state">
            No expense requests found matching your criteria.
          </div>
        ) : (
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Manager Remarks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((exp) => (
                  <tr key={exp.Expense_ID}>
                    <td>#{exp.Expense_ID}</td>
                    <td>{exp.Expense_Date}</td>
                    <td>{exp.Category}</td>
                    <td>{exp.Description}</td>
                    <td>{formatINR(exp.Amount)}</td>
                    <td>
                      <StatusBadge status={exp.Status} />
                    </td>
                    <td>
                      {exp.Manager_Remarks ? (
                        <div>
                          <div>{exp.Manager_Remarks}</div>
                          {exp.Reviewed_By && (
                            <small style={{ color: "#64748b" }}>
                              — {exp.Reviewed_By}
                            </small>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: "#94a3b8" }}>Awaiting review</span>
                      )}
                    </td>
                    <td>
                      {exp.Status === "Pending" ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleOpenEdit(exp)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(exp)}
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                          Locked
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ExpenseFormModal
        isOpen={modalOpen}
        initialExpense={editingExpense}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveExpense}
        submitting={submitting}
      />
    </SidebarLayout>
  );
}
