import React from "react";

/**
 * SidebarLayout
 * Shared dashboard shell with sidebar navigation, current user info, and top header.
 */
export default function SidebarLayout({
  user,
  title,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  children,
}) {
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">EF</div>
          <div className="sidebar-brand-text">ExpenseFlow</div>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-user-name">{user.Full_Name}</div>
          <div className="sidebar-user-email">{user.Email}</div>
          <span className="role-pill">{user.Role}</span>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`nav-item ${activeTab === item.key ? "active" : ""}`}
              onClick={() => onTabChange(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={onLogout}
          >
            Log Out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <h1>{title}</h1>
        </header>
        <div className="page-body">{children}</div>
      </main>
    </div>
  );
}
