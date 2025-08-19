import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './AuctionerDashboard.css';

const AuctionerDashboard = () => {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({
    totalItems: 0,
    activeAuctions: 0,
    totalRevenue: 0,
    completedAuctions: 0
  });
  const [activities, setActivities] = useState([]);

  const timeAgo = (dateString) => {
    if (!dateString) return '';
    const now = new Date();
    const then = new Date(dateString);
    const diffMs = Math.max(0, now - then);
    const minutes = Math.floor(diffMs / (1000 * 60));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? '' : 's'} ago`;
  };

  useEffect(() => {
    // Get user info from localStorage
    const userEmail = localStorage.getItem('loggedInUserEmail');
    const username = localStorage.getItem('username');
    if (!userEmail || !username) {
      navigate('/login');
      return;
    }
    
    setUser({
      email: userEmail,
      name: localStorage.getItem('userName') || 'Auctioner'
    });

    // Fetch seller items to compute live stats and activity
    fetch(`${API_BASE}/items/seller/${username}`)
      .then(res => res.json())
      .then(data => {
        const items = data.item || [];
        const now = new Date();
        const totalItems = items.length;
        const activeAuctions = items.filter(i => i.inspectionStatus === 'Approved' && i.biddingEndTime && new Date(i.biddingEndTime) > now).length;
        const completedAuctions = items.filter(i => i.biddingEndTime && new Date(i.biddingEndTime) <= now).length;
        const totalRevenue = items
          .filter(i => !!i.winner)
          .reduce((sum, i) => sum + (Number(i.currentBid) || 0), 0);

        setStats({ totalItems, activeAuctions, totalRevenue, completedAuctions });

        // Build recent activity list from latest updated items
        const sorted = [...items].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
        const recent = sorted.slice(0, 3).map(it => {
          let icon = '➕';
          let title = `Added new item: ${it.name}`;
          if (it.winner) {
            icon = '🎉';
            title = `${it.name} sold for $${(Number(it.currentBid) || Number(it.startingPrice) || Number(it.price) || 0).toLocaleString()}`;
          } else if ((it.totalBids || 0) > 0) {
            icon = '📈';
            title = `New bid on ${it.name}`;
          }
          return { icon, title, time: timeAgo(it.updatedAt || it.createdAt) };
        });
        setActivities(recent);
      })
      .catch(() => {
        // Keep defaults on error
      });
  }, [navigate, API_BASE]);

  const handleLogout = () => {
    localStorage.removeItem('loggedInUserEmail');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
    navigate('/login');
  };

  const quickActions = [
    {
      title: 'Add New Item',
      description: 'List a new item for auction',
      icon: '➕',
      action: () => navigate('/add-item'),
      color: '#4CAF50'
    },
    {
      title: 'My Listings',
      description: 'View and manage your items',
      icon: '📋',
      action: () => navigate('/auction-management'),
      color: '#2196F3'
    },
    {
      title: 'Track User Bids',
      description: 'See how many users are bidding live',
      icon: '👥',
      action: () => navigate('/track-user-bids'),
      color: '#FF9800'
    },
    {
      title: 'Profile Settings',
      description: 'Update your profile information',
      icon: '⚙️',
      action: () => navigate('/seller-profile'),
      color: '#9C27B0'
    }
  ];

  return (
    <div className="ad-dashboard">
      <div className="ad-header">
        <div className="ad-header-content">
          <h1>Welcome back, {user?.name || 'Auctioner'}! 🎯</h1>
          <p>Manage your auctions and track your success</p>
        </div>
        <button className="ad-logout-btn" onClick={handleLogout}>
          Logout
        </button>
      </div>

      <div className="ad-stats-grid">
        <div className="ad-stat-card">
          <div className="ad-stat-icon">📦</div>
          <div className="ad-stat-content">
            <h3>{stats.totalItems}</h3>
            <p>Total Items</p>
          </div>
        </div>
        <div className="ad-stat-card">
          <div className="ad-stat-icon">🔥</div>
          <div className="ad-stat-content">
            <h3>{stats.activeAuctions}</h3>
            <p>Active Auctions</p>
          </div>
        </div>
        <div className="ad-stat-card">
          <div className="ad-stat-icon">💰</div>
          <div className="ad-stat-content">
            <h3>${stats.totalRevenue.toLocaleString()}</h3>
            <p>Total Revenue</p>
          </div>
        </div>
        <div className="ad-stat-card">
          <div className="ad-stat-icon">✅</div>
          <div className="ad-stat-content">
            <h3>{stats.completedAuctions}</h3>
            <p>Completed Auctions</p>
          </div>
        </div>
      </div>

      <div className="ad-quick-actions">
        <h2>Quick Actions</h2>
        <div className="ad-actions-grid">
          {quickActions.map((action, index) => (
            <div 
              key={index} 
              className="ad-action-card"
              onClick={action.action}
              style={{ borderLeft: `4px solid ${action.color}` }}
            >
              <div className="ad-action-icon" style={{ backgroundColor: action.color }}>
                {action.icon}
              </div>
              <div className="ad-action-content">
                <h3>{action.title}</h3>
                <p>{action.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="ad-recent-activity">
        <h2>Recent Activity</h2>
        <div className="ad-activity-list">
          {activities.length === 0 ? (
            <div className="ad-activity-item">
              <div className="ad-activity-content">
                <p>No recent activity.</p>
              </div>
            </div>
          ) : (
            activities.map((a, idx) => (
              <div key={idx} className="ad-activity-item">
                <div className="ad-activity-icon">{a.icon}</div>
                <div className="ad-activity-content">
                  <h4>{a.title}</h4>
                  <p>{a.time}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default AuctionerDashboard;
