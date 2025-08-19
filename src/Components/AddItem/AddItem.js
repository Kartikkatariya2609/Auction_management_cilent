import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './AddItem.css';

function AddItem() {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    startingPrice: '',
    minimumBidAmount: '',
    tokenPrice: '',
    biddingStartTime: '',
    biddingEndTime: '',
    condition: 'Excellent',
    year: '',
    category: '',
    image: null,
    additionalImages: []
  });

  const [previewUrl, setPreviewUrl] = useState(null);
  const [additionalPreviews, setAdditionalPreviews] = useState([]);

  const handleChange = (e) => {
  const { name, value, files } = e.target;

  if (name === 'image' && files && files[0]) {
    const file = files[0];
    setFormData(prev => ({
      ...prev,
      [name]: file
    }));

    const fileReader = new FileReader();
    fileReader.onload = () => {
      setPreviewUrl(fileReader.result);
    };
    fileReader.readAsDataURL(file);
  } else if (name === 'additionalImages' && files && files.length > 0) {
    if (files.length > 4) {
      alert('You can only upload up to 4 additional images');
      return;
    }

    const fileArray = Array.from(files);
    setFormData(prev => ({
      ...prev,
      additionalImages: fileArray
    }));

    // Read all files and generate previews
    Promise.all(
      fileArray.map(file => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject();
          reader.readAsDataURL(file);
        });
      })
    )
    .then(results => {
      setAdditionalPreviews(results);
    })
    .catch(err => {
      console.error("Error reading files", err);
    });
  } else {
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  }
};


  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.name || !formData.description || !formData.price || !formData.biddingEndTime || !formData.minimumBidAmount || !formData.tokenPrice) {
      alert('Please fill all required fields.');
      return;
    }

    const username = localStorage.getItem('username');
    if (!username) {
      alert('Please log in before adding an item.');
      return;
    }

    // Validate auction settings
    const currentTime = new Date();
    const startTime = new Date(formData.biddingStartTime || currentTime);
    const endTime = new Date(formData.biddingEndTime);

    if (startTime < currentTime) {
      // allow immediate start if left empty or in past; normalize to now
    }
    if (endTime <= startTime) {
      alert('End time must be after start time.');
      return;
    }

    // Ensure auction runs for at least 1 hour
    const oneHourAfterStart = new Date(startTime.getTime() + 60 * 60 * 1000);
    if (endTime <= oneHourAfterStart) {
      alert('Auction must run for at least 1 hour from the start time.');
      return;
    }

    if (parseFloat(formData.minimumBidAmount) <= 0) {
      alert('Minimum bid amount must be greater than 0.');
      return;
    }

    if (parseFloat(formData.tokenPrice) < 0) {
      alert('Token price cannot be negative.');
      return;
    }

    if (parseFloat(formData.startingPrice) > parseFloat(formData.price)) {
      alert('Starting bid price cannot be higher than the item price.');
      return;
    }

    const submitData = new FormData();
    submitData.append('name', formData.name);
    submitData.append('description', formData.description);
    submitData.append('price', formData.price);
    submitData.append('startingPrice', formData.startingPrice || formData.price);
    submitData.append('minimumBidAmount', formData.minimumBidAmount);
    submitData.append('tokenPrice', formData.tokenPrice);
    if (formData.biddingStartTime) submitData.append('biddingStartTime', formData.biddingStartTime);
    submitData.append('biddingEndTime', formData.biddingEndTime);

    // Item details
    submitData.append('condition', formData.condition);
    submitData.append('year', formData.year);
    submitData.append('category', formData.category);
    submitData.append('username', username);


    // Images
    if (formData.image) {
      submitData.append('image', formData.image);
    }
    if (formData.additionalImages.length > 0) {
      formData.additionalImages.forEach(file => {
        submitData.append('additionalImages', file);
      });
    }

    fetch(`${API_BASE}/items`, {
      method: 'POST',
      body: submitData
    })
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to submit');
        }
        return response.json();
      })
      .then(data => {
        alert('Item added successfully! Start the auction from your dashboard.');
        navigate('/auction-management');
      })
      .catch(error => {
        console.error('Error:', error);
        alert('Failed to submit item.');
      });
  };

  return (
    <div className="item-container">
      <div className="item-content">
        <div className="illustration-container">
  <div className="illustration-bg">
    <div className="desk-illustration"></div>
  </div>
</div>

        <div className="item-wrapper">
          <h1 className="item-title">Add Auction Item</h1>
          <form onSubmit={handleSubmit}>
            {/* Basic Info */}
            <h2 className="section-header">Basic Item Information</h2>
            <div className="item-group">
              <label>Item Name</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </div>
            <div className="item-group">
              <label>Category</label>
              <select
                name="category"
                value={formData.category}
                onChange={handleChange}
                required
              >
                <option value="">Select a category</option>
                <option value="Art">Art</option>
                <option value="Antiques">Antiques</option>
                <option value="Collectibles">Collectibles</option>
                <option value="Electronics">Electronics</option>
                <option value="Fashion">Fashion</option>
                <option value="Jewelry">Jewelry</option>
                <option value="Home & Garden">Home & Garden</option>
                <option value="Automotive">Automotive</option>
                <option value="Sports">Sports</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="item-group">
              <label>Item Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                required
              />
            </div>
            <div className="item-group">
              <label>Item Price ($)</label>
              <input
                type="number"
                name="price"
                value={formData.price}
                onChange={handleChange}
                required
              />
            </div>

            {/* Auction Settings */}
            <h2 className="section-header">Auction Settings</h2>
            <div className="auction-info">
              <p>Configure your auction parameters to control bidding behavior and set requirements for participants.</p>
            </div>
            <div className="item-group">
              <label>Starting Bid Price ($)</label>
              <input
                type="number"
                name="startingPrice"
                value={formData.startingPrice}
                onChange={handleChange}
                placeholder="Defaults to Item Price"
              />
            </div>
            <div className="item-group">
              <label>Minimum Bid Amount ($)</label>
              <input
                type="number"
                name="minimumBidAmount"
                value={formData.minimumBidAmount}
                onChange={handleChange}
                placeholder="Minimum bid increment"
                required
              />
              <small className="field-description">Minimum amount by which bidders must increase their bids</small>
            </div>
            <div className="item-group">
              <label>Token Price ($)</label>
              <input
                type="number"
                name="tokenPrice"
                value={formData.tokenPrice}
                onChange={handleChange}
                placeholder="Non-refundable token for bidders"
                required
              />
              <small className="field-description">Non-refundable fee that bidders must pay to participate in this auction</small>
            </div>
            <div className="item-group">
              <label>Bidding Start Time (optional)</label>
              <input
                type="datetime-local"
                name="biddingStartTime"
                value={formData.biddingStartTime}
                onChange={handleChange}
                min={new Date().toISOString().slice(0, 16)}
              />
              <small className="field-description">Leave empty to start immediately when approved</small>
            </div>
            <div className="item-group">
              <label>Bidding End Time</label>
              <input
                type="datetime-local"
                name="biddingEndTime"
                value={formData.biddingEndTime}
                onChange={handleChange}
                min={new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)}
                required
              />
              <small className="field-description">Auction must run for at least 1 hour</small>
            </div>

            {/* Item Details */}
            <h2 className="section-header">Item Details</h2>
            <div className="detail-row">
              <div className="item-group">
                <label>Condition</label>
                <select
                  name="condition"
                  value={formData.condition}
                  onChange={handleChange}
                >
                  <option value="Excellent">Excellent</option>
                  <option value="Very Good">Very Good</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Poor">Poor</option>
                </select>
              </div>
              <div className="item-group">
                <label>Year</label>
                <input
                  type="text"
                  name="year"
                  value={formData.year}
                  onChange={handleChange}
                />
              </div>
            </div>

            {/* Images */}
            <h2 className="section-header">Item Images</h2>
            <div className="item-group">
              <label>Main Item Image</label>
              <input
                type="file"
                name="image"
                accept="image/*"
                onChange={handleChange}
                required
              />
              {previewUrl && (
                <div className="item-preview">
                  <img src={previewUrl} alt="Preview" />
                </div>
              )}
            </div>
            <div className="item-group">
              <label>Additional Images (Max 4)</label>
              <input
                type="file"
                name="additionalImages"
                accept="image/*"
                multiple
                onChange={handleChange}
              />
              {additionalPreviews.length > 0 && (
                <div className="additional-previews">
                  {additionalPreviews.map((preview, index) => (
                    <img
                      key={index}
                      src={preview}
                      alt={`Preview ${index + 1}`}
                      className="additional-img"
                    />
                  ))}
                </div>
              )}
            </div>

            <button 
  type="submit" 
  className="submit-btn">
  Submit Item
</button>

          </form>
        </div>
      </div>
    </div>
  );
}

export default AddItem;
