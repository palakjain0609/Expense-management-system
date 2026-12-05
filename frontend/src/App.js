import React, { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import AdminDashboard from "./pages/AdminDashboard";
import ManagerDashboard from "./pages/ManagerDashboard";
import UserDashboard from "./pages/UserDashboard";
import {
  getToken,
  getSavedUser,
  setAuthSession,
  clearAuthSession,
  getCurrentUser,
  logout as apiLogout,
} from "./services/api";

function getHomePathForRole(role) {
  if (role === "Admin") return "/admin";
  if (role === "Manager") return "/manager";
  return "/dashboard";
}

/**
 * ProtectedRoute
 * Prevents unauthorized access to role-specific dashboards.
 */
function ProtectedRoute({ user, allowedRole, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRole && user.Role !== allowedRole) {
    return <Navigate to={getHomePathForRole(user.Role)} replace />;
  }
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [checkingSession, setCheckingSession] = useState(Boolean(getToken()));

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }

    getCurrentUser()
      .then((data) => {
        setUser(data.user);
        localStorage.setItem("ems_user", JSON.stringify(data.user));
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
      })
      .finally(() => {
        setCheckingSession(false);
      });
  }, []);

  const handleLoginSuccess = (token, loggedInUser) => {
    setAuthSession(token, loggedInUser);
    setUser(loggedInUser);
  };

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch {
      // Ignore network errors on logout and clear local session
    }
    clearAuthSession();
    setUser(null);
  };

  if (checkingSession) {
    return (
      <div className="empty-state" style={{ marginTop: "80px" }}>
        Verifying session...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to={getHomePathForRole(user.Role)} replace />
            ) : (
              <LoginPage onLoginSuccess={handleLoginSuccess} />
            )
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute user={user} allowedRole="Admin">
              <AdminDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/manager"
          element={
            <ProtectedRoute user={user} allowedRole="Manager">
              <ManagerDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute user={user} allowedRole="User">
              <UserDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        <Route
          path="*"
          element={
            <Navigate
              to={user ? getHomePathForRole(user.Role) : "/login"}
              replace
            />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
