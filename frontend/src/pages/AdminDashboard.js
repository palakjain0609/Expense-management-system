import React, { useState, useEffect, useCallback } from "react";
import SidebarLayout from "../components/SidebarLayout";
import StatusBadge from "../components/StatusBadge";
import ExpenseFilters from "../components/ExpenseFilters";
import {
  formatINR,
  getAdminDashboard,
  getExpenses,
  getUsers,
  createUser,
  updateUser,
  toggleUserStatus,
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
 * AdminDashboard
 * System administrator workspace:
 * - KPI cards (Total Users, Total/Pending/Approved/Rejected Expense Requests + amounts)
 * - Recent System Activities
 * - View & filter all expense requests + inspect details
 * - Full User Management (Create, Edit, Assign Roles, Activate/Deactivate)
 */
export default function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Expense details modal
  const [selectedExpense, setSelectedExpense] = useState(null);

  // User create/edit modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "User",
  });
  const [savingUser, setSavingUser] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, expRes, usersRes] = await Promise.all([
        getAdminDashboard(),
        getExpenses(filters),
        getUsers(),
      ]);
      setStats(statsRes);
      setExpenses(expRes.expenses || []);
      setUsers(usersRes.users || []);
    } catch (err) {
      setError(err.message || "Failed to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({ full_name: "", email: "", password: "", role: "User" });
    setUserModalOpen(true);
    setError("");
  };

  const openEditUser = (targetUser) => {
    setEditingUser(targetUser);
    setUserForm({
      full_name: targetUser.Full_Name,
      email: targetUser.Email,
      password: "",
      role: targetUser.Role,
    });
    setUserModalOpen(true);
    setError("");
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!userForm.full_name.trim() || !userForm.email.trim()) {
      setError("Full name and email are required.");
      return;
    }
    if (!editingUser && userForm.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setSavingUser(true);
    try {
      if (editingUser) {
        await updateUser(editingUser.User_ID, userForm);
        setSuccessMsg("User updated successfully.");
      } else {
        await createUser(userForm);
        setSuccessMsg("New user created successfully.");
      }
      setUserModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not save user.");
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleStatus = async (targetUser) => {
    const nextStatus = !targetUser.Is_Active;
    const actionLabel = nextStatus ? "activate" : "deactivate";
    if (
      !window.confirm(
        `Are you sure you want to ${actionLabel} ${targetUser.Full_Name}?`
      )
    ) {
      return;
    }

    setError("");
    setSuccessMsg("");
    try {
      await toggleUserStatus(targetUser.User_ID, nextStatus);
      setSuccessMsg(`User ${actionLabel}d successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to update user status.");
    }
  };

  const navItems = [
    { key: "overview", label: "Dashboard Overview" },
    { key: "expenses", label: "All Expenses" },
    { key: "users", label: "User Management" },
  ];

  return (
    <SidebarLayout
      user={user}
      title="Admin Dashboard"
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
            <div className="kpi-label">Total Users</div>
            <div className="kpi-value">{stats.total_users}</div>
            <div className="kpi-sub">{stats.active_users} active accounts</div>
          </div>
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

      {activeTab === "overview" && stats && (
        <div className="panel">
          <div className="panel-header">
            <h2>Recent System Activities</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab("expenses")}
            >
              View All {stats.total_requests} Expenses
            </button>
          </div>
          <ul className="activity-list">
            {(stats.recent_activities || []).map((act, index) => (
              <li key={index} className="activity-item">
                <div>
                  <StatusBadge status={act.status} />{" "}
                  <span style={{ marginLeft: "8px" }}>{act.message}</span>
                </div>
                <span className="activity-time">{act.timestamp}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === "expenses" && (
        <div className="panel">
          <div className="panel-header">
            <h2>All Expense Requests ({expenses.length})</h2>
          </div>

          <ExpenseFilters
            filters={filters}
            onChange={setFilters}
            onReset={() => setFilters(EMPTY_FILTERS)}
            employees={users}
            showEmployeeFilter
          />

          {loading ? (
            <div className="empty-state">Loading expenses...</div>
          ) : expenses.length === 0 ? (
            <div className="empty-state">No expense records found.</div>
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
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => (
                    <tr key={exp.Expense_ID}>
                      <td>#{exp.Expense_ID}</td>
                      <td>
                        <strong>{exp.Employee_Name}</strong>
                        <div style={{ fontSize: "12px", color: "#64748b" }}>
                          {exp.Employee_Email}
                        </div>
                      </td>
                      <td>{exp.Expense_Date}</td>
                      <td>{exp.Category}</td>
                      <td>{exp.Description}</td>
                      <td>{formatINR(exp.Amount)}</td>
                      <td>
                        <StatusBadge status={exp.Status} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedExpense(exp)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "users" && (
        <div className="panel">
          <div className="panel-header">
            <h2>Registered Users ({users.length})</h2>
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateUser}
            >
              + Create User
            </button>
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Full Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Account Status</th>
                  <th>Created At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.User_ID === user.User_ID;
                  return (
                    <tr key={u.User_ID}>
                      <td>#{u.User_ID}</td>
                      <td>
                        <strong>{u.Full_Name}</strong>
                      </td>
                      <td>{u.Email}</td>
                      <td>{u.Role}</td>
                      <td>
                        <span
                          className={`status-badge ${
                            u.Is_Active ? "status-active" : "status-inactive"
                          }`}
                        >
                          {u.Is_Active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>{u.Created_At}</td>
                      <td>
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditUser(u)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              u.Is_Active ? "btn-danger" : "btn-success"
                            }`}
                            disabled={isSelf}
                            title={
                              isSelf
                                ? "Cannot deactivate your own account"
                                : undefined
                            }
                            onClick={() => handleToggleStatus(u)}
                          >
                            {u.Is_Active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Expense Details Modal */}
      {selectedExpense && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Expense #{selectedExpense.Expense_ID} Details</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedExpense(null)}
              >
                Close
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: "14px", lineHeight: 1.8 }}>
              <div>
                <strong>Employee:</strong> {selectedExpense.Employee_Name} (
                {selectedExpense.Employee_Role})
              </div>
              <div>
                <strong>Email:</strong> {selectedExpense.Employee_Email}
              </div>
              <div>
                <strong>Expense Date:</strong> {selectedExpense.Expense_Date}
              </div>
              <div>
                <strong>Category:</strong> {selectedExpense.Category}
              </div>
              <div>
                <strong>Amount:</strong>{" "}
                {formatINR(selectedExpense.Amount)}
              </div>
              <div>
                <strong>Description:</strong> {selectedExpense.Description}
              </div>
              <div>
                <strong>Status:</strong>{" "}
                <StatusBadge status={selectedExpense.Status} />
              </div>
              <div>
                <strong>Reviewed By:</strong>{" "}
                {selectedExpense.Reviewed_By || "Pending Review"}
              </div>
              <div>
                <strong>Manager Remarks:</strong>{" "}
                {selectedExpense.Manager_Remarks || "—"}
              </div>
              <div>
                <strong>Last Updated:</strong> {selectedExpense.Updated_At}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSelectedExpense(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {userModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{editingUser ? "Edit User Account" : "Create New User"}</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setUserModalOpen(false)}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveUser}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={userForm.full_name}
                    onChange={(e) =>
                      setUserForm({ ...userForm, full_name: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email Address *</label>
                  <input
                    type="email"
                    className="form-control"
                    value={userForm.email}
                    onChange={(e) =>
                      setUserForm({ ...userForm, email: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>
                    Password {editingUser ? "(leave blank to keep current)" : "*"}
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder={
                      editingUser ? "Optional new password" : "Minimum 6 characters"
                    }
                    value={userForm.password}
                    onChange={(e) =>
                      setUserForm({ ...userForm, password: e.target.value })
                    }
                    required={!editingUser}
                  />
                </div>

                <div className="form-group">
                  <label>Role *</label>
                  <select
                    className="form-control"
                    value={userForm.role}
                    onChange={(e) =>
                      setUserForm({ ...userForm, role: e.target.value })
                    }
                  >
                    <option value="User">User (Employee)</option>
                    <option value="Manager">Manager (Approver)</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setUserModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingUser}
                >
                  {savingUser
                    ? "Saving..."
                    : editingUser
                    ? "Save Changes"
                    : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
