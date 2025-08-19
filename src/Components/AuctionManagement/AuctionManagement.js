import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './AuctionManagement.css';

const AuctionManagement = () => {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, active, ended, pending
  const [starting, setStarting] = useState({}); // track starting state per item
  const [showRelistModal, setShowRelistModal] = useState(false);
  const [relistStartTime, setRelistStartTime] = useState('');
  const [relistEndTime, setRelistEndTime] = useState('');
  const [relistTarget, setRelistTarget] = useState(null);
  const [relistSubmitting, setRelistSubmitting] = useState(false);
  const [winInfoById, setWinInfoById] = useState({}); // { [auctionId]: { winner, finalPaid, paymentUID } }

  useEffect(() => {
    fetchAuctions();
  }, []);

  const fetchAuctions = async () => {
    try {
      const username = localStorage.getItem('username');
      const response = await axios.get(`${API_BASE}/items/seller/${username}`);
      setAuctions(response.data.item || []);
      // Enrich ended auctions with winner + payment UID info
      const list = response.data.item || [];
      const ended = list.filter(a => a.biddingEndTime && new Date(a.biddingEndTime) <= new Date());
      if (ended.length > 0) {
        const infos = await Promise.all(ended.map(async (a) => {
          try {
            const sRes = await axios.get(`${API_BASE}/api/bid-now/summary/${a._id}`);
            const winner = sRes.data?.winner || null;
            const totalBids = Number(sRes.data?.totalBids || 0);
            const highestBid = sRes.data?.highestBid;
            let finalPaid = false;
            let paymentUID = '';
            if (winner?._id) {
              const hRes = await axios.get(`${API_BASE}/api/payments/history/${a._id}?userId=${winner._id}`);
              const final = Array.isArray(hRes.data?.finals) ? hRes.data.finals.find(f => f.type === 'final') : null;
              if (final && final.status === 'paid') {
                finalPaid = true;
                paymentUID = final.paymentIntentId || final.sessionId || '';
              }
            }
            return { id: a._id, winner, finalPaid, paymentUID, totalBids, highestBid };
          } catch { return { id: a._id, winner: null, finalPaid: false, paymentUID: '', totalBids: 0, highestBid: null }; }
        }));
        const map = {};
        for (const it of infos) map[it.id] = { winner: it.winner, finalPaid: it.finalPaid, paymentUID: it.paymentUID, totalBids: it.totalBids, highestBid: it.highestBid };
        setWinInfoById(map);
      } else {
        setWinInfoById({});
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching auctions:', error);
      setLoading(false);
    }
  };

  const getAuctionStatus = (auction) => {
    if (auction.status === 'Rejected') return 'Rejected';
    if (auction.status === 'Pending') return 'Pending Approval';
    
    const now = new Date();
    const endTime = new Date(auction.biddingEndTime);
    
    if (endTime <= now) {
      return auction.winner ? 'Sold' : 'Ended (No Winner)';
    }
    return 'Active';
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return '#28a745';
      case 'Sold': return '#007bff';
      case 'Ended (No Winner)': return '#dc3545';
      case 'Pending Approval': return '#ffc107';
      case 'Rejected': return '#dc3545';
      default: return '#6c757d';
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const formatPrice = (price) => {
    return `$${parseFloat(price).toLocaleString()}`;
  };

  const handleViewDetails = (auctionId) => {
    navigate(`/item/${auctionId}`);
  };

  const handleEditAuction = (auctionId) => {
    navigate(`/edit-item/${auctionId}`);
  };

  const openRelistModal = (auction) => {
    const nowISO = new Date().toISOString().slice(0, 16);
    const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16);
    setRelistStartTime(nowISO);
    setRelistEndTime(oneHourFromNow);
    setRelistTarget(auction);
    setShowRelistModal(true);
  };

  const confirmRelist = async () => {
    if (!relistTarget || !relistEndTime) return;
    try {
      setRelistSubmitting(true);
      setStarting(prev => ({ ...prev, [relistTarget._id]: true }));
      await axios.post(`${API_BASE}/items/relist/${relistTarget._id}`, {
        biddingStartTime: relistStartTime,
        biddingEndTime: relistEndTime,
        startingPrice: relistTarget.startingPrice,
        minimumBidAmount: relistTarget.minimumBidAmount,
        tokenPrice: relistTarget.tokenPrice,
      });
      await fetchAuctions();
      alert('Item relisted. Press Start Auction to make it live.');
      setShowRelistModal(false);
      setRelistTarget(null);
    } catch (err) {
      console.error('Error relisting:', err);
      alert(err.response?.data?.message || 'Failed to relist item');
    } finally {
      setRelistSubmitting(false);
      setStarting(prev => ({ ...prev, [relistTarget?._id]: false }));
    }
  };
  const handleStartAuction = async (auctionId) => {
    try {
      setStarting(prev => ({ ...prev, [auctionId]: true }));
      await axios.patch(`${API_BASE}/items/${auctionId}`, {
        inspectionStatus: 'Approved',
        status: 'Approved'
      });
      // Refresh list after starting
      await fetchAuctions();
    } catch (err) {
      console.error('Error starting auction:', err);
      alert(err.response?.data?.message || 'Failed to start auction');
    } finally {
      setStarting(prev => ({ ...prev, [auctionId]: false }));
    }
  };

  const filteredAuctions = auctions.filter(auction => {
    const status = getAuctionStatus(auction);
    switch (filter) {
      case 'active': return status === 'Active';
      case 'ended': return status === 'Sold' || status === 'Ended (No Winner)';
      case 'pending': return status === 'Pending Approval';
      default: return true;
    }
  });

  const handleRemoveFromSeller = async (auctionId) => {
    if (!window.confirm('Remove this item from your listings? You can re-add it later by creating a new auction.')) return;
    try {
      await axios.patch(`${API_BASE}/items/seller-delete/${auctionId}`);
      await fetchAuctions();
    } catch (err) {
      console.error('Seller delete error:', err);
      alert(err.response?.data?.message || 'Failed to remove item');
    }
  };

  const handleDeletePermanent = async (auctionId, status) => {
    // Only allow permanent delete for Ended/Sold/Pending (not Active live auctions)
    const allowed = ['Sold', 'Ended (No Winner)', 'Pending Approval', 'Rejected', 'Draft'];
    if (!allowed.includes(status)) {
      alert('Live auctions cannot be deleted. End or unapprove first.');
      return;
    }
    if (!window.confirm('Permanently delete this auction? This will remove it for everyone.')) return;
    try {
      await axios.delete(`${API_BASE}/items/${auctionId}`);
      await fetchAuctions();
    } catch (err) {
      console.error('Permanent delete error:', err);
      alert(err.response?.data?.message || 'Failed to delete item');
    }
  };

  if (loading) {
    return (
      <div className="am-container">
        <div className="am-loading">Loading auctions...</div>
      </div>
    );
  }

  return (
    <div className="am-container">
      <div className="am-header">
        <h1>My Auctions</h1>
        <button 
          className="am-add-btn"
          onClick={() => navigate('/add-item')}
        >
          + Add New Auction
        </button>
      </div>

      <div className="am-filters">
        <button 
          className={`am-filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All ({auctions.length})
        </button>
        <button 
          className={`am-filter-btn ${filter === 'active' ? 'active' : ''}`}
          onClick={() => setFilter('active')}
        >
          Active ({auctions.filter(a => getAuctionStatus(a) === 'Active').length})
        </button>
        <button 
          className={`am-filter-btn ${filter === 'ended' ? 'active' : ''}`}
          onClick={() => setFilter('ended')}
        >
          Ended ({auctions.filter(a => ['Sold', 'Ended (No Winner)'].includes(getAuctionStatus(a))).length})
        </button>
        <button 
          className={`am-filter-btn ${filter === 'pending' ? 'active' : ''}`}
          onClick={() => setFilter('pending')}
        >
          Pending ({auctions.filter(a => getAuctionStatus(a) === 'Pending Approval').length})
        </button>
      </div>

      <div className="am-auctions-grid">
        {filteredAuctions.length === 0 ? (
          <div className="am-empty">
            <p>No auctions found.</p>
            <button 
              className="am-add-btn"
              onClick={() => navigate('/add-item')}
            >
              Create Your First Auction
            </button>
          </div>
        ) : (
          filteredAuctions.map((auction) => {
            let status = getAuctionStatus(auction);
            const infoForStatus = winInfoById[auction._id];
            const endedNow = new Date(auction.biddingEndTime) <= new Date();
            if (endedNow && infoForStatus?.winner) {
              status = 'Sold';
            }
            const statusColor = getStatusColor(status);
            
            return (
              <div key={auction._id} className="am-auction-card">
                <div className="am-auction-image">
                  <img
                    src={auction.image && auction.image.startsWith('/uploads')
                      ? `${API_BASE}${auction.image}`
                      : (auction.image || `https://via.placeholder.com/300x200?text=${encodeURIComponent(auction.name)}`)}
                    alt={auction.name}
                  />
                  <div className="am-status-badge" style={{ backgroundColor: statusColor }}>
                    {status}
                  </div>
                  {auction.inspectionStatus !== 'Approved' && (
                    <button
                      className="am-start-overlay"
                      disabled={!!starting[auction._id]}
                      onClick={() => handleStartAuction(auction._id)}
                      title="Make this auction live for bidders"
                    >
                      {starting[auction._id] ? 'Starting…' : 'Start Auction'}
                    </button>
                  )}
                </div>
                
                <div className="am-auction-content">
                  <h3>{auction.name}</h3>
                  <p className="am-description">{auction.description.substring(0, 100)}...</p>
                  
                  <div className="am-auction-details">
                    <div className="am-detail-row">
                      <span className="am-label">Starting Price:</span>
                      <span className="am-value">{formatPrice(auction.startingPrice)}</span>
                    </div>
                    <div className="am-detail-row">
                      <span className="am-label">Current Bid:</span>
                      <span className="am-value">{formatPrice((winInfoById[auction._id]?.highestBid) ?? (auction.currentBid || auction.startingPrice))}</span>
                    </div>
                    <div className="am-detail-row">
                      <span className="am-label">Total Bids:</span>
                      <span className="am-value">{(winInfoById[auction._id]?.totalBids) ?? (auction.totalBids || 0)}</span>
                    </div>
                    <div className="am-detail-row">
                      <span className="am-label">Ends:</span>
                      <span className="am-value">{formatDate(auction.biddingEndTime)}</span>
                    </div>
                    {(() => {
                      const info = winInfoById[auction._id];
                      const ended = new Date(auction.biddingEndTime) <= new Date();
                      if (!ended) return null;
                      const w = info?.winner;
                      const fallbackId = info?.winner ? null : undefined; // placeholder for future
                      return (
                        <>
                          <div className="am-detail-row">
                            <span className="am-label">Winner:</span>
                            <span className="am-value winner">{w ? (w.name || w.username || w.email || w._id) : 'No winner'}</span>
                          </div>
                          {w && (
                            <div className="am-detail-row">
                              <span className="am-label">Final Payment:</span>
                              <span className="am-value">{info?.finalPaid ? 'Paid' : 'Pending'}</span>
                            </div>
                          )}
                          {w && info?.finalPaid && info?.paymentUID && (
                            <div className="am-detail-row">
                              <span className="am-label">Payment UID:</span>
                              <span className="am-value"><code>{info.paymentUID}</code></span>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  
                  <div className="am-auction-actions">
                    <button 
                      className="am-action-btn view"
                      onClick={() => handleViewDetails(auction._id)}
                    >
                      View Details
                    </button>
                    {status === 'Active' && (
                      <button 
                        className="am-action-btn edit"
                        onClick={() => handleEditAuction(auction._id)}
                      >
                        Edit
                      </button>
                    )}
                    {status === 'Sold' || status === 'Ended (No Winner)' ? (
                      <button
                        className="am-action-btn edit"
                        onClick={() => openRelistModal(auction)}
                      >
                        Re-Auction
                      </button>
                    ) : null}
                    <button
                      className="am-action-btn edit"
                      onClick={() => handleRemoveFromSeller(auction._id)}
                      title="Remove from your listings"
                    >
                      Remove
                    </button>
                    <button
                      className="am-action-btn edit"
                      onClick={() => handleDeletePermanent(auction._id, status)}
                      title="Delete permanently for everyone"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {showRelistModal && (
        <div
          className="am-modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div
            className="am-modal"
            style={{
              background: '#fff',
              padding: '20px',
              borderRadius: '8px',
              width: 'min(90vw, 420px)'
            }}
          >
            <h3 style={{ marginTop: 0 }}>Re-Auction Item</h3>
            <p style={{ marginTop: '4px', color: '#555' }}>Set start and end time. If start is in the future, bidders will see it under Upcoming.</p>
            <label style={{ display: 'block', marginTop: '12px', marginBottom: '6px' }}>Start datetime</label>
            <input
              type="datetime-local"
              value={relistStartTime}
              min={new Date().toISOString().slice(0, 16)}
              onChange={(e) => setRelistStartTime(e.target.value)}
              style={{ width: '100%', padding: '8px' }}
            />
            <label style={{ display: 'block', marginTop: '12px', marginBottom: '6px' }}>End datetime</label>
            <input
              type="datetime-local"
              value={relistEndTime}
              min={relistStartTime || new Date().toISOString().slice(0, 16)}
              onChange={(e) => setRelistEndTime(e.target.value)}
              style={{ width: '100%', padding: '8px' }}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button onClick={() => setShowRelistModal(false)} disabled={relistSubmitting}>Cancel</button>
              <button onClick={confirmRelist} disabled={relistSubmitting}>
                {relistSubmitting ? 'Relisting…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuctionManagement;
