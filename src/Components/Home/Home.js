import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './Home.css';
import ChatBot from '../ChatBot/ChatBot';

import { useNavigate } from 'react-router-dom';


const Home = () => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(''); // formatted time left tied to current item
  const [isImageLoaded, setIsImageLoaded] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const navigate = useNavigate();

  // Check if user is logged in
  useEffect(() => {
    const userEmail = localStorage.getItem('loggedInUserEmail');
    const role = localStorage.getItem('userRole');
    if (userEmail) {
      setIsLoggedIn(true);
      setUserRole(role);
    }
  }, []);


  const [auctionItems, setAuctionItems] = useState([]);

  // Load items dynamically
  useEffect(() => {
    const loadItems = async () => {
      try {
        const role = localStorage.getItem('userRole');
        if (role === 'auctioner') {
          const username = localStorage.getItem('username');
          if (!username) {
            setAuctionItems([]);
            return;
          }
          const res = await fetch(`http://localhost:5000/items/seller/${encodeURIComponent(username)}`);
          const data = await res.json();
          const items = Array.isArray(data?.item) ? data.item : [];
          const mapped = items.map(it => ({
            image: it.image,
            title: it.name,
            currentBid: it.currentBid || it.startingPrice || it.price,
            bids: it.totalBids || 0,
            biddingEndTime: it.biddingEndTime,
          }));
          setAuctionItems(mapped);
        } else {
          const res = await fetch('http://localhost:5000/items');
          const data = await res.json();
          const now = new Date();
          const approvedUpcomingOrActive = (Array.isArray(data) ? data : []).filter(it => 
            (it.inspectionStatus === 'Approved' || it.status === 'Approved') &&
            (!it.biddingEndTime || new Date(it.biddingEndTime) > now)
          );
          const mapped = approvedUpcomingOrActive.map(it => ({
            image: it.image,
            title: it.name,
            currentBid: it.currentBid || it.startingPrice || it.price,
            bids: it.totalBids || 0,
            biddingStartTime: it.biddingStartTime,
            biddingEndTime: it.biddingEndTime,
          }));
          setAuctionItems(mapped);
        }
      } catch (e) {
        setAuctionItems([]);
      }
    };
    loadItems();
  }, [userRole]);

  const services = [
    {
      image: 'https://janineshroff.co.uk/wp-content/uploads/2017/08/janineshroff_projects_live-auctioneers0.jpg?w=1568',
      title: 'Live Auctions',
      description: 'Participate in real-time auctions from anywhere in the world.',
    },
    {
      image: 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?auto=format&fit=crop&w=300&q=80',
      title: 'Secure Transactions',
      description: 'Enjoy safe and reliable payment processing for every bid.',
    },
    {
      image: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=300&q=80',
      title: 'Global Marketplace',
      description: 'Connect with a worldwide community of buyers and sellers.',
    },
  ];

  // Carousel auto-slide
  useEffect(() => {
    if (isImageLoaded) {
      const slideInterval = setInterval(() => {
        setCurrentImageIndex((prev) => (prev + 1) % auctionItems.length);
      }, 5000);
      return () => clearInterval(slideInterval);
    }
  }, [auctionItems.length, isImageLoaded]);

  // Update countdown based on current item's biddingEndTime
  useEffect(() => {
    const interval = setInterval(() => {
      const current = auctionItems[currentImageIndex];
      if (!current?.biddingEndTime) {
        setTimeLeft('—');
        return;
      }
      const end = new Date(current.biddingEndTime).getTime();
      const now = Date.now();
      const diff = end - now;
      if (diff <= 0) {
        setTimeLeft('Ended');
        return;
      }
      const d = Math.floor(diff / (1000*60*60*24));
      const h = Math.floor((diff % (1000*60*60*24)) / (1000*60*60));
      const m = Math.floor((diff % (1000*60*60)) / (1000*60));
      const s = Math.floor((diff % (1000*60)) / 1000);
      setTimeLeft(`${d ? d + 'd ' : ''}${h}h ${m}m ${s}s`);
    }, 1000);
    return () => clearInterval(interval);
  }, [auctionItems, currentImageIndex]);

  const formatTime = (text) => text;

  const goToNextImage = () => setCurrentImageIndex((prev) => (prev + 1) % auctionItems.length);
  const goToPrevImage = () => setCurrentImageIndex((prev) => (prev === 0 ? auctionItems.length - 1 : prev - 1));

  
  
  const scrollToSection = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="home-page">
     {/* Banner Section */}
<section className="hp-banner-section">
  <div className="hp-banner-container">
    {isLoggedIn ? (
      <>
        <h1 className="hp-hero-title">Welcome back, {userRole === 'auctioner' ? 'Auctioner' : 'Bidder'}! 🎯</h1>
        <p className="hp-hero-subtitle">
          {userRole === 'auctioner' 
            ? 'Manage your auctions and track your success' 
            : 'Discover amazing items and place your winning bids'
          }
        </p>
        <h2 className="hp-hero-tagline">
          {userRole === 'auctioner' 
            ? 'Your Auction Management Hub' 
            : 'Your Bidding Adventure Awaits'
          }
        </h2>
        <p className="hp-hero-description">
          {userRole === 'auctioner'
            ? 'Monitor your listings, track bids, and maximize your profits with our comprehensive auction management tools.'
            : 'Browse thousands of unique items, place competitive bids, and win the auctions you love.'
          }
        </p>
        <div className="hp-banner-buttons">
          <button className="hp-banner-button" onClick={() => {
            if (userRole === 'auctioner') {
              navigate('/auctioner-dashboard');
            } else {
              navigate('/bidder-dashboard');
            }
          }}>
            {userRole === 'auctioner' ? 'Go to Dashboard' : 'Start Bidding'}
          </button>
          <button className="hp-banner-button-secondary" onClick={() => {
            if (userRole === 'auctioner') {
              navigate('/add-item');
            } else {
              navigate('/items-gallery');
            }
          }}>
            {userRole === 'auctioner' ? 'Add New Item' : 'Browse Auctions'}
          </button>
        </div>
      </>
    ) : (
      <>
        <h1 className="hp-hero-title">Bid Smarter. Win Bigger.</h1>
        <p className="hp-hero-subtitle">Your Trusted Auction Platform for Unique Finds & Fair Deals</p>
        <h2 className="hp-hero-tagline">A World of Auctions at Your Fingertips</h2>
        <p className="hp-hero-description">
          Discover a global marketplace where transparency, speed, and security drive every transaction.
        </p>
        <button className="hp-banner-button" onClick={() => navigate('/register')}>
          Start Bidding Now
        </button>
      </>
    )}
  </div>
</section>


      {/* Hero Section */}
      <section className="hp-hero-section" id="hero">
        <div className="hp-hero-content">
         
          

          {/* Carousel */}
          <div className="hp-carousel">
            <button className="hp-carousel-btn prev" onClick={() => auctionItems.length > 0 && goToPrevImage()} aria-label="Previous item">
              &larr;
            </button>
            <div className="hp-carousel-image-wrapper">
              <img
                src={
                  auctionItems[currentImageIndex]?.image
                    ? (auctionItems[currentImageIndex].image.startsWith('/uploads')
                        ? `http://localhost:5000${auctionItems[currentImageIndex].image}`
                        : auctionItems[currentImageIndex].image)
                    : ''
                }
                alt={auctionItems[currentImageIndex]?.title || ''}
                className="hp-carousel-image"
                onLoad={() => setIsImageLoaded(true)}
              />
              <div className="hp-bid-info">
                <div className="hp-bid-details">
                  <h3>{auctionItems[currentImageIndex]?.title || ''}</h3>
                  {userRole !== 'auctioner' && (
                    <>
                      <p>Current Bid: <span>{auctionItems[currentImageIndex]?.currentBid}</span></p>
                      <p>Bids: {auctionItems[currentImageIndex]?.bids}</p>
                      <p className="hp-countdown">
                        {auctionItems[currentImageIndex]?.biddingStartTime && new Date(auctionItems[currentImageIndex].biddingStartTime) > new Date()
                          ? <>Starts On: <span>{new Date(auctionItems[currentImageIndex].biddingStartTime).toLocaleString()}</span></>
                          : <>Time Left: <span>{timeLeft}</span></>}
                      </p>
                    </>
                  )}
                </div>
                <button 
                        className="hp-bid-button" 
                        onClick={() => {
                          const userEmail = localStorage.getItem('loggedInUserEmail');
                          if (userEmail) {
                            const role = localStorage.getItem('userRole');
                            if (role === 'bidder') {
                              navigate('/items-gallery');
                            } else if (role === 'auctioner') {
                              navigate('/auction-management');
                            } else {
                              navigate('/login');
                            }
                          } else {
                            navigate('/login');
                          }
                        }}
                      >
                        Live Auction
                      </button>

              </div>
            </div>
            <button className="hp-carousel-btn next" onClick={() => auctionItems.length > 0 && goToNextImage()} aria-label="Next item">
              &rarr;
            </button>
          </div>

          <div className="hp-hero-buttons">
            <button className="hp-cta-button" onClick={() => {
              const userEmail = localStorage.getItem('loggedInUserEmail');
              if (userEmail) {
                const userRole = localStorage.getItem('userRole');
                if (userRole === 'auctioner') {
                  // Show all products available for auction (items gallery)
                  navigate('/items-gallery');
                } else {
                  navigate('/bidder-dashboard');
                }
              } else {
                navigate('/register');
              }
            }}>Get Started</button>
            <button className="hp-learn-more-btn" onClick={() => scrollToSection('features')}>
              Learn More
            </button>
          </div>
        </div>
      </section>

      {/* Bidder-only chat assistant */}
      {userRole === 'bidder' && <ChatBot />}

      {/* Features Section */}
      <section className="hp-features-section" id="features">
        <div className="hp-section-container">
          <h2 className="hp-section-title">Why BidMaster Stands Out</h2>
          <div className="hp-features-grid">
            <div className="hp-feature-item">
              <div className="hp-feature-icon">
                <span>🔍</span>
              </div>
              <h3>Intuitive Bidding</h3>
              <p>Effortlessly place bids and track auctions with our user-friendly interface.</p>
            </div>
            <div className="hp-feature-item">
              <div className="hp-feature-icon">
                <span>⚡</span>
              </div>
              <h3>Real-Time Insights</h3>
              <p>Stay updated with live notifications and auction progress.</p>
            </div>
            <div className="hp-feature-item">
              <div className="hp-feature-icon">
                <span>🔒</span>
              </div>
              <h3>Trusted Security</h3>
              <p>Enjoy peace of mind with our encrypted payment system.</p>
            </div>
            <div className="hp-feature-item">
              <div className="hp-feature-icon">
                <span>🌍</span>
              </div>
              <h3>Global Reach</h3>
              <p>Connect with buyers and sellers worldwide in one vibrant marketplace.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Our Services Section */}
      <section className="hp-services-section" id="services">
        <div className="hp-section-container">
          <h2 className="hp-section-title">Our Services</h2>
          <div className="hp-services-grid">
            {services.map((service, index) => (
              <div key={index} className="hp-service-card">
                <div className="hp-service-image-container">
                  <img
                    src={service.image}
                    alt={service.title}
                    className="hp-service-image"
                  />
                  <div className="hp-service-overlay">
                    <span className="service-icon">{service.title[0]}</span>
                  </div>
                </div>
                <div className="hp-service-content">
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="hp-stats-section">
        <div className="hp-section-container">
          <h2 className="hp-section-title">Our Impact</h2>
          <div className="hp-stats-grid">
            <div className="hp-stat-item">
              <h3>10K+</h3>
              <p>Active Users</p>
            </div>
            <div className="hp-stat-item">
              <h3>5K+</h3>
              <p>Auctions Completed</p>
            </div>
            <div className="hp-stat-item">
              <h3>$1M+</h3>
              <p>Total Bids Value</p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="hp-testimonials-section">
        <div className="hp-section-container">
          <h2 className="hp-section-title">What Our Users Say</h2>
          <div className="hp-testimonials-grid">
            <div className="hp-testimonial-item">
              <div className="hp-testimonial-quote">"</div>
              <p>BidMaster made selling my old guitar so easy and profitable!</p>
              <h4>- Sarah M.</h4>
            </div>
            <div className="hp-testimonial-item">
              <div className="hp-testimonial-quote">"</div>
              <p>I found a rare collectible at an amazing price. Love this platform!</p>
              <h4>- James T.</h4>
            </div>
          </div>
          <Link to="/aboutus" className="hp-explore-more">Explore Our Story</Link>
        </div>
      </section>
    </div>
  );
};

export default Home;