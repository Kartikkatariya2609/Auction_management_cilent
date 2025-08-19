import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { NavLink, useNavigate } from "react-router-dom";
import "./Nav.css";
import NotificationBell from "../NotificationBell/NotificationBell";

function Nav() {
  const [notifications, setNotifications] = useState([]);
  const [user, setUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [items, setItems] = useState([]);
  const navigate = useNavigate();

  const userId = localStorage.getItem("userId");
  const username = JSON.parse(localStorage.getItem("user"))?.username;

  // Fetch notifications
  const fetchNotifications = useCallback(async () => {
    if (!username) return;
    try {
      const res = await axios.get(`http://localhost:5000/api/notifications/${username}`);
      setNotifications(res.data);
    } catch (err) {
      console.error("Error fetching notifications:", err);
    }
  }, [username]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Fetch user profile data
  useEffect(() => {
    const fetchUser = async () => {
      try {
        if (!userId) {
          setUser(null); // Clear if no userId found
          return;
        }

        const { data } = await axios.get(`http://localhost:5000/users/${userId}`);
        setUser(data.user);
      } catch (err) {
        console.error("Failed to load user info", err);
        setUser(null); // Reset on failure
      }
    };

    fetchUser();
  }, [userId]);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("userId");
    setUser(null); // Clear user state
    window.location.href = "/login"; // Full refresh to clear navbar
  };

  // Load items once for suggestions
  useEffect(() => {
    const load = async () => {
      try {
        const res = await axios.get("http://localhost:5000/items");
        const list = Array.isArray(res.data) ? res.data : res.data.items || [];
        setItems(list);
      } catch (e) {
        setItems([]);
      }
    };
    load();
  }, []);

  // Search handler (filter locally)
  const handleSearch = () => {
    if (!searchTerm.trim()) {
      // Show generic suggestions (categories + approved auctions)
      setSearchResults([]);
      setShowSuggestions(true);
      return;
    }
    const q = searchTerm.toLowerCase();
    const filtered = items.filter(item =>
      item.name.toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q)
    );
    setSearchResults(filtered);
    setShowSuggestions(true);
  };

  const handleSuggestionClick = (item) => {
    setSearchTerm("");
    setShowSuggestions(false);
    navigate(`/item/${item._id}`);
  };

  return (
    <div>
      {/* Top Navbar */}
      <nav className="navbar">
        {/* Logo */}
        <div className="logo">
          <NavLink to="/home">
            <img src="/favicon.ico" alt="AuctionApp Logo" className="logo-img" />
          </NavLink>
        </div>

        {/* Search Bar */}
        <div className="navsearch-bar" style={{ position: 'relative' }}>
          <input
            type="text"
            placeholder="Search auctions..."
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value);
              setShowSuggestions(true);
              handleSearch();
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          />
          {showSuggestions && (
            <div style={{ position: 'absolute', top: '42px', left: 0, right: 0, background: '#fff', border: '1px solid #ccc', borderTop: 'none', zIndex: 100, maxHeight: '320px', overflowY: 'auto', borderRadius: '8px' }}>
              <div style={{ padding: '8px 10px', borderBottom: '1px solid #f2f2f2', color: '#666', fontSize: 12 }}>Categories</div>
              {Array.from(new Set(items.map(i => i.category).filter(Boolean)))
                .filter(cat => !searchTerm || cat.toLowerCase().includes(searchTerm.toLowerCase()))
                .slice(0, 10)
                .map(cat => (
                  <div key={cat}
                    onMouseDown={() => {
                      setSearchTerm("");
                      setShowSuggestions(false);
                      navigate(`/items-gallery?category=${encodeURIComponent(cat)}`);
                    }}
                    style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #f8f8f8' }}
                  >{cat}</div>
                ))}
              <div style={{ padding: '8px 10px', borderBottom: '1px solid #f2f2f2', color: '#666', fontSize: 12 }}>Auctions</div>
              {(searchResults.length ? searchResults : items)
                .filter(i => (i.inspectionStatus === 'Approved' || i.status === 'Approved'))
                .filter(i => !searchTerm || i.name.toLowerCase().includes(searchTerm.toLowerCase()))
                .slice(0, 8)
                .map(i => (
                  <div key={i._id}
                    onMouseDown={() => handleSuggestionClick(i)}
                    style={{ padding: '10px', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', borderBottom: '1px solid #f8f8f8' }}
                  >
                    <img alt={i.name} src={i.image && i.image.startsWith('/uploads') ? `http://localhost:5000${i.image}` : `https://via.placeholder.com/40?text=${encodeURIComponent(i.name)}`}
                      style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                    <div>
                      <div style={{ fontWeight: 600, color: '#222' }}>{i.name}</div>
                      <div style={{ fontSize: 12, color: '#666' }}>{i.category || 'Uncategorized'}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <div className="nav-links">
          <NavLink to="/home" className={({ isActive }) => isActive ? 'active' : undefined}>Home</NavLink>
          <NavLink to="/aboutUs" className={({ isActive }) => isActive ? 'active' : undefined}>About Us</NavLink>
          <NavLink to="/contactUs" className={({ isActive }) => isActive ? 'active' : undefined}>Contact Us</NavLink>

          {!user ? (
            <NavLink to="/login" className="login-btn">Login</NavLink>
          ) : (
            <>
              <NotificationBell username={username} fetchNotifications={fetchNotifications} />
              <button className="logout-btn" onClick={handleLogout}>Logout</button>
              <NavLink to="/profile" className="profile-widget">
  <img
    src={
      user.profileImage
        ? `http://localhost:5000${user.profileImage}`
        : "/images/default-avatar.png"
    }
    alt="Profile"
    className="nav-profile-image"
  />
  <span className="nav-profile-name">{user.name}</span>
</NavLink>

            </>
          )}
        </div>
      </nav>
    </div>
  );
}

export default Nav;
