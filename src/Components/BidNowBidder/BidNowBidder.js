import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import axios from "axios";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import "./BidNowBidderStyles.css";

const BidNowBidder = () => {
  const { itemId } = useParams();
  const [currentBid, setCurrentBid] = useState(0);
  const [bidInput, setBidInput] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const [outbidAlert, setOutbidAlert] = useState(false);
  const [bidHistory, setBidHistory] = useState([]);
  const [itemDetails, setItemDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [auctionSummary, setAuctionSummary] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null);
  const [auctionEnded, setAuctionEnded] = useState(false);
  const [isLast15Minutes, setIsLast15Minutes] = useState(false);
  const [hasWon, setHasWon] = useState(false);
  const [outbidNotification, setOutbidNotification] = useState(false);
  const [showRetrieveConfirmation, setShowRetrieveConfirmation] = useState(false);
  const [bidToRetrieve, setBidToRetrieve] = useState(null);
  const [tokenPaid, setTokenPaid] = useState(false);
  const [tokenRemainingMs, setTokenRemainingMs] = useState(0);
  const previousHighestBidRef = useRef(null);
  const previousHighestBidderRef = useRef(null);
  const pdfRef = useRef(null); // Added the missing ref
  const navigate = useNavigate();
  const location = useLocation();
  const currentUserId = localStorage.getItem('userId') || 'testuser';
  const currentUserRole = localStorage.getItem('userRole') || '';
  const currentUsername = localStorage.getItem('username') || '';
  const [bidStats, setBidStats] = useState({
    totalBids: 0,
    wonAuctions: 0,
    successRate: 0,
    averageBidAmount: 0
  });


// Function to download PDF using html2canvas & jsPDF
  const downloadPDF = async () => {
    const input = pdfRef.current;
    if (!input) return;

    try {
      const canvas = await html2canvas(input, { scale: 2 });
      const imgData = canvas.toDataURL("image/png");

      const pdf = new jsPDF("p", "mm", "a4");
      const imgWidth = 210; // A4 size width in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width; // Maintain aspect ratio

      pdf.addImage(imgData, "PNG", 0, 10, imgWidth, imgHeight);
      pdf.save("Auction_Details.pdf");
    } catch (error) {
      console.error("Error generating PDF:", error);
    }
  };




  // Countdown timer effect
  useEffect(() => {
    if (!itemDetails?.biddingEndTime) return;

    const calculateTimeLeft = () => {
      const endTime = new Date(itemDetails.biddingEndTime).getTime();
      const now = new Date().getTime();
      const difference = endTime - now;

      // Track last 15 minutes (may be useful for UX, but no retrieval UI)
      setIsLast15Minutes(difference <= 15 * 60 * 1000);

      if (difference <= 0) {
        setAuctionEnded(true);
        // Check if current user won
        if (bidHistory.length > 0 && bidHistory[0].userId === currentUserId) {
          setHasWon(true);
        }
        return null;
      }

      return {
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((difference % (1000 * 60)) / 1000)
      };
    };

    setTimeLeft(calculateTimeLeft());

    const timer = setInterval(() => {
      const newTimeLeft = calculateTimeLeft();
      setTimeLeft(newTimeLeft);
      if (!newTimeLeft) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [itemDetails?.biddingEndTime, bidHistory, currentUserId]);

  // Fetch item details and bid data
  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!itemId) return;

        // Fetch item details
        const itemResponse = await axios.get(`http://localhost:5000/items/${itemId}`);
        setItemDetails(itemResponse.data);

        // Fetch current highest bid
        const bidResponse = await axios.get(`http://localhost:5000/api/bid-now/highest/${itemId}`);
        if (bidResponse.data && bidResponse.data.bidAmount) {
          // Check if we were outbid by another user
          if (previousHighestBidRef.current && 
              previousHighestBidRef.current < bidResponse.data.bidAmount &&
              previousHighestBidderRef.current === currentUserId &&
              bidResponse.data.userId !== currentUserId) { // Only show notification if outbid by another user
            setOutbidNotification(true);
            // Play notification sound
            const audio = new Audio('/notification.mp3');
            audio.play().catch(err => console.log('Audio play failed:', err));
          }
          
          setCurrentBid(bidResponse.data.bidAmount);
          previousHighestBidRef.current = bidResponse.data.bidAmount;
          previousHighestBidderRef.current = bidResponse.data.userId;
        } else {
          setCurrentBid(itemResponse.data.startingPrice || itemResponse.data.price);
          previousHighestBidRef.current = itemResponse.data.startingPrice || itemResponse.data.price;
          previousHighestBidderRef.current = null;
        }

        // Fetch bid history
        const historyResponse = await axios.get(`http://localhost:5000/api/bid-now/item/${itemId}`);
        setBidHistory(historyResponse.data);

        // Fetch auction summary (for auctioners view)
        const summaryResponse = await axios.get(`http://localhost:5000/api/bid-now/summary/${itemId}`);
        setAuctionSummary(summaryResponse.data);

        // Check token status for current user
        if (currentUserRole === 'bidder') {
          try {
            const tokenRes = await axios.get(`http://localhost:5000/api/payments/token-status/${itemId}/${currentUserId}`);
            setTokenPaid(!!tokenRes.data?.paid);
            setTokenRemainingMs(Number(tokenRes.data?.remainingMs || 0));
          } catch (e) {
            setTokenPaid(false);
            setTokenRemainingMs(0);
          }
        }
        
        setLoading(false);
      } catch (err) {
        console.error("Error fetching data:", err);
        setError("Failed to load data. Please try again later.");
        setLoading(false);
      }
    };

    const calculateBidStats = async () => {
      try {
        const response = await axios.get(`http://localhost:5000/api/bid-now/stats/${currentUserId}`);
        setBidStats(response.data);
      } catch (err) {
        console.error("Error fetching bid statistics:", err);
      }
    };

    // If returning from Stripe success URL, re-check token and clean URL
    const q = new URLSearchParams(location.search);
    if (q.get('token') === 'success') {
      const sessionId = q.get('session_id');
      if (sessionId) {
        // Confirm token payment immediately (fallback if webhook hasn't processed yet)
        axios.get(`http://localhost:5000/api/payments/token-confirm?session_id=${encodeURIComponent(sessionId)}`)
          .then(() => {
            // Re-check token status
            if (currentUserRole === 'bidder') {
              axios.get(`http://localhost:5000/api/payments/token-status/${itemId}/${currentUserId}`)
                .then(res => { setTokenPaid(!!res.data?.paid); setTokenRemainingMs(Number(res.data?.remainingMs || 0)); })
                .catch(() => {});
            }
          })
          .catch(() => {});
      }
      if (currentUserRole === 'bidder') {
        axios.get(`http://localhost:5000/api/payments/token-status/${itemId}/${currentUserId}`)
          .then(res => { setTokenPaid(!!res.data?.paid); setTokenRemainingMs(Number(res.data?.remainingMs || 0)); })
          .catch(() => {});
      }
      // Clean query string
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }

    fetchData();
    calculateBidStats();
    
    // Set up polling for bid updates
    const pollInterval = setInterval(() => {
      fetchData();
      calculateBidStats();
    }, 5000); // Poll every 5 seconds
    
    return () => clearInterval(pollInterval);
  }, [itemId, currentUserId, location.search, currentUserRole]);

  // Clear outbid notification after 5 seconds
  useEffect(() => {
    if (outbidNotification) {
      const timer = setTimeout(() => {
        setOutbidNotification(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [outbidNotification]);

  useEffect(() => {
    if (auctionEnded) {
      notifyWinnerIfNeeded(itemId);
    }
  }, [auctionEnded, itemId]);

  const placeBid = async () => {
    if (auctionEnded) {
      alert("This auction has ended!");
      return;
    }

    const bidValue = parseFloat(bidInput);
    if (bidValue && bidValue > currentBid) {
      try {
        // Place bid in bid system
        const response = await axios.post('http://localhost:5000/api/bid-now', {
          itemId,
          userId: currentUserId,
          bidAmount: bidValue
        });

        setCurrentBid(bidValue);
        setConfirmation(true);
        setOutbidAlert(false);
        setBidInput("");
        
        // Update bid history
        setBidHistory(prev => [...prev, response.data]);

        // Clear confirmation after 3 seconds
        setTimeout(() => setConfirmation(false), 3000);
      } catch (err) {
        console.error("Error placing bid:", err);
        if (err?.response?.status === 402) {
          const goPay = window.confirm('Token payment required before bidding. Pay token now?');
          if (goPay) {
            try {
              const resp = await axios.post('http://localhost:5000/api/payments/token-session', { itemId, userId: currentUserId });
              if (resp.data?.url) {
                window.location.href = resp.data.url;
              } else if (resp.data?.id) {
                window.location.href = `https://checkout.stripe.com/c/pay/${resp.data.id}`;
              } else {
                alert('Failed to get checkout session URL');
              }
            } catch (e2) {
              alert(e2.response?.data?.message || 'Failed to start token payment');
            }
          }
        } else {
          alert(err.response?.data?.message || "Failed to place bid. Please try again.");
        }
      }
    } else {
      alert("Please enter a bid higher than the current one!");
    }
  };

  // Retrieve bid feature removed

  const startAuction = async () => {
    try {
      await axios.patch(`http://localhost:5000/items/${itemId}`, {
        inspectionStatus: 'Approved',
        status: 'Approved'
      });
      setItemDetails(prev => ({ ...prev, inspectionStatus: 'Approved', status: 'Approved' }));
      alert('Auction started. Your item is now visible to bidders.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to start auction');
    }
  };

  // Retrieve bid feature removed

  const handleProceedToPay = async () => {
    try {
      // Get winning bid and any paid token to compute pending amount
      const sRes = await axios.get(`http://localhost:5000/api/bid-now/summary/${itemId}`);
      const highest = Number(sRes.data?.highestBid || 0);
      const tRes = await axios.get(`http://localhost:5000/api/payments/history/${itemId}?userId=${currentUserId}`);
      const token = Array.isArray(tRes.data?.tokens) ? tRes.data.tokens.find(t => t.status === 'paid') : null;
      const tokenDollars = token ? (Number(token.amount || 0) / 100) : 0;
      const pending = Math.max(0, highest - tokenDollars);
      if (pending <= 0) { alert('No pending amount.'); return; }

      const fRes = await axios.post('http://localhost:5000/api/payments/final-session', {
        itemId,
        userId: currentUserId,
        pendingAmount: pending
      });
      if (fRes.data?.url) {
        window.location.href = fRes.data.url;
      } else if (fRes.data?.id) {
        window.location.href = `https://checkout.stripe.com/c/pay/${fRes.data.id}`;
      } else {
        alert('Failed to get final payment link');
      }
    } catch (e) {
      alert(e.response?.data?.message || 'Failed to create final payment');
    }
  };

  const formatTimeLeft = () => {
    if (!timeLeft) return "Auction Ended";
    
    const { days, hours, minutes, seconds } = timeLeft;
    const parts = [];
    
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    parts.push(`${seconds}s`);
    
    return parts.join(" ");
  };

  const notifyWinnerIfNeeded = async (auctionId) => {
    try {
      const response = await fetch(`http://localhost:5000/api/items/check-end/${auctionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      const data = await response.json();
      console.log('Winner notification response:', data.message);
    } catch (error) {
      console.error('Error notifying winner:', error);
    }
  };

  if (loading) return <div className="loading">Loading...</div>;
  if (error) return <div className="error">{error}</div>;
  if (!itemDetails) return <div className="error">Item not found</div>;

  const requiresToken = Number(itemDetails?.tokenPrice) > 0;

  return (
    <div className="BidNowBidderWrapper">
      <div className="BidNowBidderHeader">
        <h1 className="BidNowBidderTitle">Auction Details</h1>
        <button className="downloadPdf-btn" onClick={downloadPDF}>
          Download PDF
        </button>
      </div>

      <div className="BidNowBidderContent" ref={pdfRef}>  
        <main className="BidNowBidderMain">
          <div className="BidNowBidderLeft">
            <h1>{itemDetails.name}</h1>
            <div className="BidNowBidderImageGallery">
              <img
                src={itemDetails.image.startsWith('/uploads')
                  ? `http://localhost:5000${itemDetails.image}`
                  : `https://via.placeholder.com/400?text=${encodeURIComponent(itemDetails.name)}`}
                alt={itemDetails.name}
                className="BidNowBidderZoomable"
              />
            </div>
            <div className="BidNowBidderDescription">
              <h2>Description</h2>
              <p>{itemDetails.description}</p>
            </div>
            
            {/* Bid History Section */}
            <div className="BidNowBidderHistory">
              <h2>Live Auction</h2>
              <div className="BidNowBidderHistoryList">
                {bidHistory.map((bid, index) => (
                  <div 
                    key={index} 
                    className={`BidNowBidderHistoryItem ${bid.userId === currentUserId ? 'your-bid' : ''}`}
                  >
                    <span className="bid-amount">${bid.bidAmount}</span>
                    <span className="bid-user">{bid.userId === currentUserId ? 'You' : 'User ' + bid.userId.slice(-4)}</span>
                    <span className="bid-time">{new Date(bid.bidTimestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="BidNowBidderRight">
            <div className="BidNowBidderPrices">
              <div className="starting-price">
                <h3>Starting Price</h3>
                <p>${parseFloat(itemDetails.startingPrice || itemDetails.price).toFixed(2)}</p>
              </div>
              <div className="current-bid">
                <h3>Current Highest Bid</h3>
                <p>${currentBid.toFixed(2)}</p>
              </div>
            </div>

            <div className="BidNowBidderTimer">
              <h2>Time Remaining</h2>
              <p className={auctionEnded ? 'auction-ended' : ''}>{formatTimeLeft()}</p>
              <p className="end-time">Ends at: {new Date(itemDetails.biddingEndTime).toLocaleString()}</p>
              {/* Retrieval warning removed */}
              {currentUserRole === 'bidder' && tokenPaid && (
                <div className="token-paid-badge" style={{marginTop:'8px', color:'#0a7', fontWeight:600}}>
                  Token paid — bidding unlocked{tokenRemainingMs > 0 ? ` (expires in ${Math.max(0, Math.floor(tokenRemainingMs / 3600000))}h ${Math.max(0, Math.floor((tokenRemainingMs % 3600000) / 60000))}m)` : ''}
                </div>
              )}
            </div>

            {!auctionEnded && currentUserRole === 'bidder' && (!requiresToken || tokenPaid) && (
              <div className="BidNowBidderBidForm">
                <input
                  type="number"
                  value={bidInput}
                  onChange={(e) => setBidInput(e.target.value)}
                  placeholder="Enter your bid"
                  min={currentBid + 1}
                  step="0.01"
                />
                <button onClick={placeBid}>Place Bid</button>
                {/* Retrieve My Bid button removed */}
                <div className="terms-text">
                  By placing a bid, you agree to our{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer">
                    Terms and Conditions
                  </a>.
                </div>
              </div>
            )}

            {/* Token required UI */}
            {!auctionEnded && currentUserRole === 'bidder' && requiresToken && !tokenPaid && (
              <div className="BidNowBidderBidForm">
                <p style={{ color: '#333' }}>To enter this live auction, please pay the non-refundable token of ${parseFloat(itemDetails.tokenPrice || 0).toFixed(2)}.</p>
                <button onClick={async () => {
                  try {
                    const resp = await axios.post('http://localhost:5000/api/payments/token-session', {
                      itemId,
                      userId: currentUserId
                    });
                    if (resp.data?.url) {
                      window.location.href = resp.data.url;
                    } else if (resp.data?.id) {
                      // Fallback: some Stripe versions provide a direct payment link via id path
                      window.location.href = `https://checkout.stripe.com/c/pay/${resp.data.id}`;
                    } else {
                      alert('Failed to get checkout session URL');
                    }
                  } catch (err) {
                    alert(err.response?.data?.message || 'Failed to start token payment');
                  }
                }}>Pay Token & Enter Auction</button>
              </div>
            )}

            {/* If auctioner or no role, show info instead of bid UI */}
            {!auctionEnded && currentUserRole === 'auctioner' && (
              <div className="BidNowBidderBidForm" style={{ textAlign: 'left' }}>
                <h3>Auction Insights</h3>
                <div className="insights-grid">
                  <div>
                    <strong>Highest Bid:</strong>
                    <div>${(auctionSummary?.highestBid ?? (currentBid || 0)).toLocaleString()}</div>
                  </div>
                  <div>
                    <strong>Total Bids:</strong>
                    <div>{auctionSummary?.totalBids ?? bidHistory.length}</div>
                  </div>
                  <div>
                    <strong>Unique Bidders:</strong>
                    <div>{auctionSummary?.numBidders ?? '-'}</div>
                  </div>
                  <div>
                    <strong>Ends At:</strong>
                    <div>{new Date(itemDetails.biddingEndTime).toLocaleString()}</div>
                  </div>
                </div>
                {auctionSummary?.winner && (
                  <div style={{ marginTop: '10px' }}>
                    <strong>Winner:</strong>
                    <div>{auctionSummary.winner.name} ({auctionSummary.winner.username})</div>
                  </div>
                )}
                {!auctionSummary?.winner && auctionEnded && (
                  <div style={{ marginTop: '10px' }}>
                    <strong>Winner:</strong>
                    <div>No winner</div>
                  </div>
                )}
                {/* Start Auction button only for the seller and if not yet approved */}
                {itemDetails.username === currentUsername && itemDetails.inspectionStatus !== 'Approved' && (
                  <div style={{ marginTop: '15px' }}>
                    <button onClick={startAuction}>Start Auction</button>
                  </div>
                )}
              </div>
            )}

            {/* Retrieval confirmation dialog removed */}

            {/* Notifications */}
            {confirmation && (
              <div className="confirmation-message">
                Your bid has been placed successfully!
              </div>
            )}
            {outbidNotification && (
              <div className="outbid-notification">
                <div className="outbid-content">
                  <span className="outbid-icon">⚠</span>
                  <p>You have been outbid! Place a higher bid to stay in the auction.</p>
                </div>
              </div>
            )}
            {auctionEnded && (
              <div className="auction-ended-message">
                {hasWon ? (
                  <>
                    <p>Congratulations! You won the auction!</p>
                    {currentUserRole === 'bidder' && (
                      <button onClick={handleProceedToPay} className="proceed-to-pay-button">
                        Proceed to Payment
                      </button>
                    )}
                  </>
                ) : (
                  <p>This auction has ended. Better luck next time!</p>
                )}
              </div>
            )}

            {currentUserRole === 'bidder' && (
              <div className="BidNowBidderStats">
                <h2>Your Bidding Statistics</h2>
                <div className="stats-grid">
                  <div className="stat-item">
                    <h3>Total Bids</h3>
                    <p>{bidStats.totalBids}</p>
                  </div>
                  <div className="stat-item">
                    <h3>Won Auctions</h3>
                    <p>{bidStats.wonAuctions}</p>
                  </div>
                  <div className="stat-item">
                    <h3>Success Rate</h3>
                    <p>{bidStats.successRate}%</p>
                  </div>
                  <div className="stat-item">
                    <h3>Average Bid</h3>
                    <p>${bidStats.averageBidAmount.toFixed(2)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div> 
    </div>
  );
};

export default BidNowBidder;