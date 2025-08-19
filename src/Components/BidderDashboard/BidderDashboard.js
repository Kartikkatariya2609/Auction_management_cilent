import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './BidderDashboard.css';

const BidderDashboard = () => {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;

  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({
    totalBids: 0,
    activeBids: 0,
    totalSpent: 0,
    wonAuctions: 0,
  });
  const [featured, setFeatured] = useState([]);
  const [activities, setActivities] = useState([]);

  useEffect(() => {
    const init = async () => {
      const userEmail = localStorage.getItem('loggedInUserEmail');
      const userId = localStorage.getItem('userId');
      const name = localStorage.getItem('username') || localStorage.getItem('userName') || 'Bidder';
      if (!userEmail || !userId) {
        navigate('/login');
        return;
      }
      setUser({ email: userEmail, name, id: userId });

      try {
        // Stats
        const sResp = await axios.get(`${API_BASE}/api/bid-now/stats/${userId}`);
        if (sResp?.data) setStats(sResp.data);
      } catch (e) {
        // keep defaults
      }

      try {
        // Featured: approved & active items
        const iResp = await axios.get(`${API_BASE}/items`);
        const items = Array.isArray(iResp.data) ? iResp.data : [];
        const now = new Date();
        const approvedActive = items.filter(it =>
          (it.inspectionStatus === 'Approved' || it.status === 'Approved') &&
          (!it.biddingEndTime || new Date(it.biddingEndTime) > now)
        ).slice(0, 3);
        const mapped = approvedActive.map(it => ({
          _id: it._id,
          title: it.name,
          current: `$${parseFloat(it.currentBid || it.startingPrice || it.price || 0).toLocaleString()}`,
          timeLeft: timeLeftText(it.biddingEndTime),
          image: it.image?.startsWith('/uploads') ? `${API_BASE}${it.image}` : (it.image || `https://via.placeholder.com/300x200?text=${encodeURIComponent(it.name)}`),
        }));
        setFeatured(mapped);
      } catch (e) {
        setFeatured([]);
      }

      try {
        // Recent activity: last bids by user
        const bResp = await axios.get(`${API_BASE}/api/bid-now/user/${userId}`);
        const bids = Array.isArray(bResp.data) ? bResp.data : [];
        const sorted = bids
          .sort((a, b) => new Date(b.bidTimestamp || b.createdAt) - new Date(a.bidTimestamp || a.createdAt))
          .slice(0, 5);
        setActivities(sorted);
      } catch (e) {
        setActivities([]);
      }
    };
    init();
  }, [navigate, API_BASE]);

  const timeLeftText = (end) => {
    if (!end) return '—';
    const diff = new Date(end) - new Date();
    if (diff <= 0) return 'Ended';
    const d = Math.floor(diff / (1000*60*60*24));
    const h = Math.floor((diff % (1000*60*60*24)) / (1000*60*60));
    const m = Math.floor((diff % (1000*60*60)) / (1000*60));
    return `${d ? d + 'd ' : ''}${h}h ${m}m`;
  };

  const handleLogout = () => {
    localStorage.removeItem('loggedInUserEmail');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
    localStorage.removeItem('username');
    navigate('/login');
  };

  const quickActions = [
    { title: 'Browse Auctions', description: 'Find items to bid on', icon: '🔍', action: () => navigate('/items-gallery'), color: '#4CAF50' },
    { title: 'My Bids', description: 'Track your active bids', icon: '📊', action: () => navigate('/my-bids'), color: '#2196F3' },
    { title: 'Won Items', description: 'View your winning bids', icon: '🏆', action: () => navigate('/won-items'), color: '#FF9800' },
    { title: 'Profile Settings', description: 'Update your profile information', icon: '⚙️', action: () => navigate('/bidder-profile'), color: '#9C27B0' },
  ];

  return (
    <div className="bd-dashboard">
      <div className="bd-header">
        <div className="bd-header-content">
          <h1>Welcome back, {user?.name || 'Bidder'}! 🎯</h1>
          <p>Discover amazing items and place your winning bids</p>
        </div>
        <button className="bd-logout-btn" onClick={handleLogout}>Logout</button>
      </div>

      <div className="bd-stats-grid">
        <div className="bd-stat-card"><div className="bd-stat-icon">🎯</div><div className="bd-stat-content"><h3>{stats.totalBids}</h3><p>Total Bids</p></div></div>
        <div className="bd-stat-card"><div className="bd-stat-icon">🔥</div><div className="bd-stat-content"><h3>{stats.activeBids}</h3><p>Active Bids</p></div></div>
        <div className="bd-stat-card"><div className="bd-stat-icon">💰</div><div className="bd-stat-content"><h3>${Number(stats.totalSpent || 0).toLocaleString()}</h3><p>Total Spent</p></div></div>
        <div className="bd-stat-card"><div className="bd-stat-icon">🏆</div><div className="bd-stat-content"><h3>{stats.wonAuctions}</h3><p>Won Auctions</p></div></div>
      </div>

      <div className="bd-quick-actions">
        <h2>Quick Actions</h2>
        <div className="bd-actions-grid">
          {quickActions.map((action, index) => (
            <div key={index} className="bd-action-card" onClick={action.action} style={{ borderLeft: `4px solid ${action.color}` }}>
              <div className="bd-action-icon" style={{ backgroundColor: action.color }}>{action.icon}</div>
              <div className="bd-action-content"><h3>{action.title}</h3><p>{action.description}</p></div>
            </div>
          ))}
        </div>
      </div>

      <div className="bd-recent-auctions">
        <h2>Featured Auctions</h2>
        <div className="bd-auctions-grid">
          {featured.map((auction) => (
            <div key={auction._id} className="bd-auction-card">
              <div className="bd-auction-image">
                <img src={auction.image} alt={auction.title} />
                <div className="bd-auction-overlay">
                  <button className="bd-bid-now-btn" onClick={() => navigate(`/bid-now/${auction._id}`)}>Bid Now</button>
                </div>
              </div>
              <div className="bd-auction-content">
                <h3>{auction.title}</h3>
                <div className="bd-auction-details">
                  <span className="bd-current-bid">Current: {auction.current}</span>
                  <span className="bd-time-left">⏰ {auction.timeLeft}</span>
                </div>
              </div>
            </div>
          ))}
          {featured.length === 0 && <p>No featured auctions right now.</p>}
        </div>
      </div>

      <div className="bd-recent-activity">
        <h2>Recent Activity</h2>
        <div className="bd-activity-list">
          {activities.map((b) => (
            <div key={b._id} className="bd-activity-item">
              <div className="bd-activity-icon">📈</div>
              <div className="bd-activity-content">
                <h4>Placed bid: ${Number(b.bidAmount).toLocaleString()}</h4>
                <p>{new Date(b.bidTimestamp || b.createdAt).toLocaleString()}</p>
              </div>
            </div>
          ))}
          {activities.length === 0 && (
            <div className="bd-activity-item">
              <div className="bd-activity-icon">ℹ️</div>
              <div className="bd-activity-content">
                <h4>No recent activity</h4>
                <p>Start bidding to see updates here.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BidderDashboard;
