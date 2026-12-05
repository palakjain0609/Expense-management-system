/**
 * services/api.js
 * ---------------
 * Centralized API client for communicating with the Flask backend.
 * Every request automatically includes the saved Bearer token (if logged in)
 * and throws a readable Error message if the backend returns an error status.
 */

const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:5000/api";

export function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getToken() {
  return localStorage.getItem("ems_token");
}

export function setAuthSession(token, user) {
  localStorage.setItem("ems_token", token);
  localStorage.setItem("ems_user", JSON.stringify(user));
}

export function getSavedUser() {
  const raw = localStorage.getItem("ems_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  localStorage.removeItem("ems_token");
  localStorage.removeItem("ems_user");
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  return data;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export function login(email, password) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout() {
  return request("/auth/logout", { method: "POST" });
}

export function getCurrentUser() {
  return request("/auth/me");
}

// ---------------------------------------------------------------------------
// Users (Admin) & Employees (Dropdown Filters)
// ---------------------------------------------------------------------------

export function getUsers() {
  return request("/users");
}

export function getEmployees() {
  return request("/employees");
}

export function createUser(payload) {
  return request("/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateUser(userId, payload) {
  return request(`/users/${userId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function toggleUserStatus(userId, isActive) {
  return request(`/users/${userId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ is_active: isActive }),
  });
}

// ---------------------------------------------------------------------------
// Expenses (CRUD & Filtering)
// ---------------------------------------------------------------------------

export function getExpenses(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      params.append(key, String(value).trim());
    }
  });
  const queryString = params.toString();
  return request(`/expenses${queryString ? `?${queryString}` : ""}`);
}

export function createExpense(payload) {
  return request("/expenses", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateExpense(expenseId, payload) {
  return request(`/expenses/${expenseId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteExpense(expenseId) {
  return request(`/expenses/${expenseId}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Approvals (Manager)
// ---------------------------------------------------------------------------

export function approveExpense(expenseId, remarks) {
  return request(`/expenses/${expenseId}/approve`, {
    method: "POST",
    body: JSON.stringify({ remarks }),
  });
}

export function rejectExpense(expenseId, remarks) {
  return request(`/expenses/${expenseId}/reject`, {
    method: "POST",
    body: JSON.stringify({ remarks }),
  });
}

export function getApprovalHistory() {
  return request("/approvals/history");
}

// ---------------------------------------------------------------------------
// Dashboard Statistics
// ---------------------------------------------------------------------------

export function getAdminDashboard() {
  return request("/dashboard/admin");
}

export function getManagerDashboard() {
  return request("/dashboard/manager");
}

export function getUserDashboard() {
  return request("/dashboard/user");
}
