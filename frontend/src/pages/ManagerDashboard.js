import React, { useState, useEffect, useCallback } from "react";
import SidebarLayout from "../components/SidebarLayout";
import StatusBadge from "../components/StatusBadge";
import ExpenseFilters from "../components/ExpenseFilters";
import {
  formatINR,
  getManagerDashboard,
  getExpenses,
  getEmployees,
  getApprovalHistory,
  approveExpense,
  rejectExpense,
} from "../services/api";

const EMPTY_FILTERS = {
  search: "",
  employee_id: "",
  category: "",
  status: "",
  date_from: "",
  date_to: "",
};

/**
 * ManagerDashboard
 * Approver workspace:
 * - View submitted expense requests and employee details
 * - Filter by employee, date, category, and status
 * - Approve or reject Pending requests with required remarks
 * - Enforces rule: Managers cannot approve/reject their own requests
 * - View Approval History
 */
export default function ManagerDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("review");
  const [stats, setStats] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [history, setHistory] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Decision modal state
  const [decisionModal, setDecisionModal] = useState({
    open: false,
    expense: null,
    action: "Approved", // 'Approved' or 'Rejected'
  });
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, expRes, empRes, histRes] = await Promise.all([
        getManagerDashboard(),
        getExpenses(filters),
        getEmployees(),
        getApprovalHistory(),
      ]);
      setStats(statsRes);
      setExpenses(expRes.expenses || []);
      setEmployees(empRes.employees || []);
      setHistory(histRes.history || []);
    } catch (err) {
      setError(err.message || "Failed to load manager dashboard.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDecisionModal = (expense, action) => {
    setDecisionModal({ open: true, expense, action });
    setRemarks("");
    setError("");
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!remarks.trim()) {
      setError("Manager remarks are required.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccessMsg("");
    try {
      const { expense, action } = decisionModal;
      if (action === "Approved") {
        await approveExpense(expense.Expense_ID, remarks.trim());
        setSuccessMsg(`Expense #${expense.Expense_ID} approved.`);
      } else {
        await rejectExpense(expense.Expense_ID, remarks.trim());
        setSuccessMsg(`Expense #${expense.Expense_ID} rejected.`);
      }
      setDecisionModal({ open: false, expense: null, action: "Approved" });
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to process decision.");
    } finally {
      setSubmitting(false);
    }
  };

  const navItems = [
    { key: "review", label: "Review Expenses" },
    { key: "history", label: "Approval History" },
  ];

  return (
    <SidebarLayout
      user={user}
      title="Manager Dashboard"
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
            <div className="kpi-label">Team Requests</div>
            <div className="kpi-value">{stats.total_requests}</div>
            <div className="kpi-sub">{formatINR(stats.total_amount)}</div>
          </div>
          <div className="kpi-card pending">
            <div className="kpi-label">Pending Review</div>
            <div className="kpi-value">{stats.pending_requests}</div>
            <div className="kpi-sub">{formatINR(stats.pending_amount)}</div>
          </div>
          <div className="kpi-card approved">
            <div className="kpi-label">Approved</div>
            <div className="kpi-value">{stats.approved_requests}</div>
            <div className="kpi-sub">{formatINR(stats.approved_amount)}</div>
          </div>
          <div className="kpi-card rejected">
            <div className="kpi-label">Rejected</div>
            <div className="kpi-value">{stats.rejected_requests}</div>
            <div className="kpi-sub">{formatINR(stats.rejected_amount)}</div>
          </div>
        </div>
      )}

      {activeTab === "review" && (
        <div className="panel">
          <div className="panel-header">
            <h2>Submitted Expense Requests</h2>
          </div>

          <ExpenseFilters
            filters={filters}
            onChange={setFilters}
            onReset={() => setFilters(EMPTY_FILTERS)}
            employees={employees}
            showEmployeeFilter
          />

          {loading ? (
            <div className="empty-state">Loading expense requests...</div>
          ) : expenses.length === 0 ? (
            <div className="empty-state">No expense requests match your filters.</div>
          ) : (
            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Employee</th>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Remarks</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => {
                    const isOwnExpense = exp.User_ID === user.User_ID;
                    const canProcess = exp.Status === "Pending" && !isOwnExpense;

                    return (
                      <tr key={exp.Expense_ID}>
                        <td>#{exp.Expense_ID}</td>
                        <td>
                          <strong>{exp.Employee_Name}</strong>
                        </td>
                        <td>{exp.Expense_Date}</td>
                        <td>{exp.Category}</td>
                        <td>{exp.Description}</td>
                        <td>{formatINR(exp.Amount)}</td>
                        <td>
                          <StatusBadge status={exp.Status} />
                        </td>
                        <td>{exp.Manager_Remarks || "—"}</td>
                        <td>
                          {canProcess ? (
                            <div className="actions-cell">
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => openDecisionModal(exp, "Approved")}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => openDecisionModal(exp, "Rejected")}
                              >
                                Reject
                              </button>
                            </div>
                          ) : isOwnExpense && exp.Status === "Pending" ? (
                            <span style={{ color: "#64748b", fontSize: "12px" }}>
                              Own request
                            </span>
                          ) : (
                            <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                              Processed
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div className="panel">
          <div className="panel-header">
            <h2>Approval & Rejection History</h2>
          </div>

          {history.length === 0 ? (
            <div className="empty-state">No approval history recorded yet.</div>
          ) : (
            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>History ID</th>
                    <th>Expense ID</th>
                    <th>Employee</th>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Decision</th>
                    <th>Reviewed By</th>
                    <th>Manager Remarks</th>
                    <th>Action Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.History_ID}>
                      <td>#{item.History_ID}</td>
                      <td>#{item.Expense_ID}</td>
                      <td>{item.Employee_Name}</td>
                      <td>{item.Category}</td>
                      <td>{formatINR(item.Amount)}</td>
                      <td>
                        <StatusBadge status={item.New_Status} />
                      </td>
                      <td>{item.Manager_Name}</td>
                      <td>{item.Manager_Remarks}</td>
                      <td>{item.Action_Date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {decisionModal.open && decisionModal.expense && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>
                {decisionModal.action === "Approved"
                  ? "Approve Expense Request"
                  : "Reject Expense Request"}
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setDecisionModal({ open: false, expense: null, action: "Approved" })
                }
              >
                Close
              </button>
            </div>

            <form onSubmit={handleDecisionSubmit}>
              <div className="modal-body">
                <p style={{ marginBottom: "12px", fontSize: "14px" }}>
                  <strong>Employee:</strong> {decisionModal.expense.Employee_Name}
                  <br />
                  <strong>Amount:</strong>{" "}
                  {formatINR(decisionModal.expense.Amount)} (
                  {decisionModal.expense.Category})
                  <br />
                  <strong>Description:</strong> {decisionModal.expense.Description}
                </p>

                <div className="form-group">
                  <label>Manager Remarks *</label>
                  <textarea
                    rows="3"
                    className="form-control"
                    placeholder="Enter reason or remarks for the employee..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    setDecisionModal({ open: false, expense: null, action: "Approved" })
                  }
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`btn ${
                    decisionModal.action === "Approved" ? "btn-success" : "btn-danger"
                  }`}
                  disabled={submitting}
                >
                  {submitting
                    ? "Submitting..."
                    : decisionModal.action === "Approved"
                    ? "Confirm Approval"
                    : "Confirm Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
