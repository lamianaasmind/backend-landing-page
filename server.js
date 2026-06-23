require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const { isValidPhoneNumber } = require('libphonenumber-js');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// MongoDB Connection
if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI).then(() => {
    console.log("MongoDB Connected Successfully!");
  }).catch((err) => {
    console.log("MongoDB Connection Error: ", err);
  });
} else {
  console.log("WARNING: MONGO_URI is not set in .env");
}

const dns = require('dns');
const { promisify } = require('util');
const resolveMx = promisify(dns.resolveMx);

// Validation Helpers
const verifyEmailDomain = async (email) => {
  try {
    const domain = email.split('@')[1];
    if (!domain) return false;
    const addresses = await resolveMx(domain);
    return addresses && addresses.length > 0;
  } catch (error) {
    return false;
  }
};

const isValidEmailFormat = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const isValidPhone = (phone, country = 'BD') => {
  try {
    return isValidPhoneNumber(phone, country);
  } catch (error) {
    return false;
  }
};

// Contact Form Schema
const contactSchema = new mongoose.Schema({
  name: String,
  company: String,
  email: String,
  phone: String,
  message: String,
  date: { type: Date, default: Date.now }
});
const Contact = mongoose.model('Contact', contactSchema);

// Project Form Schema
const projectSchema = new mongoose.Schema({
  name: String,
  company: String,
  email: String,
  phone: String,
  message: String,
  date: { type: Date, default: Date.now }
});
const Project = mongoose.model('Project', projectSchema);

// Nodemailer Transporter Setup
const transporter = nodemailer.createTransport({
  service: 'gmail', // Use your email provider
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Endpoint for the standard Contact form
app.post('/api/contact', async (req, res) => {
  console.log("Received request at /api/contact:", req.body);
  try {
    const { name, company, email, phone, country = 'BD', message } = req.body;

    if (!name || !email || !message) {
      console.log("Validation failed for contact form");
      return res.status(400).json({ success: false, error: 'Name, Email, and Message are required.' });
    }

    if (!isValidEmailFormat(email)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email format.' });
    }

    const isDomainValid = await verifyEmailDomain(email);
    if (!isDomainValid) {
      return res.status(400).json({ success: false, error: 'The email domain does not exist or cannot receive emails.' });
    }

    if (phone && !isValidPhone(phone, country)) {
      return res.status(400).json({ success: false, error: 'Invalid phone number for the selected country.' });
    }

    // Save to Database
    const newContact = new Contact({ name, company, email: email.trim(), phone, message });
    await newContact.save();
    console.log("Contact saved to DB!");

    // Send Email to Admin (You)
    const adminMailOptions = {
      from: process.env.EMAIL_USER,
      to: process.env.RECEIVER_EMAIL || process.env.EMAIL_USER,
      subject: `New Contact Form Submission from ${name}`,
      text: `
Name: ${name}
Company: ${company || 'Not Provided'}
Email: ${email}
Phone: ${phone || 'Not Provided'}
Message:
${message}
      `,
    };

    // Send Auto-Reply to Customer
    const customerMailOptions = {
      from: process.env.EMAIL_USER,
      to: email.trim(),
      subject: `Thank you for contacting AdsProWeb!`,
      text: `Hello ${name},\n\nThank you for reaching out to AdsProWeb! We have received your message and our team will get back to you shortly.\n\nYour Message:\n"${message}"\n\nBest Regards,\nAdsProWeb Team\nhttps://adsproweb.com`,
    };

    await transporter.sendMail(adminMailOptions);
    await transporter.sendMail(customerMailOptions);
    console.log("Emails sent successfully to admin and customer!");
    res.status(200).json({ success: true, message: 'Message sent and saved successfully!' });
  } catch (error) {
    console.error('Error in contact form:', error);
    res.status(500).json({ success: false, error: 'Failed to process request.' });
  }
});

// Endpoint for the Start a Project Modal form
app.post('/api/project', async (req, res) => {
  console.log("Received request at /api/project:", req.body);
  try {
    const { name, company, email, phone, country = 'BD', message } = req.body;

    if (!name || !email || !phone || !message) {
      return res.status(400).json({ success: false, error: 'Name, Email, Phone, and Message are required.' });
    }
    if (!isValidEmailFormat(email)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email format (e.g. user@example.com).' });
    }
    const isDomainValid = await verifyEmailDomain(email);
    if (!isDomainValid) {
      return res.status(400).json({ success: false, error: 'The email domain does not exist or cannot receive emails.' });
    }
    if (!isValidPhone(phone, country)) {
      return res.status(400).json({ success: false, error: 'Invalid phone number for the selected country.' });
    }

    // Save to Database (All data now stored in Contact collection as requested)
    const newContact = new Contact({ name, company, email: email.trim(), phone, message });
    await newContact.save();
    console.log("Form data saved to Contact DB!");

    // Send Email to Admin (You)
    const adminMailOptions = {
      from: process.env.EMAIL_USER,
      to: process.env.RECEIVER_EMAIL || process.env.EMAIL_USER,
      subject: `New Project Inquiry from ${name}`,
      text: `
Start a Project Inquiry:

Name: ${name}
Company: ${company || 'Not Provided'}
Email: ${email}
Phone: ${phone}

Message:
${message}
      `,
    };

    // Send Auto-Reply to Customer
    const customerMailOptions = {
      from: process.env.EMAIL_USER,
      to: email.trim(),
      subject: `Your Project Inquiry at AdsProWeb`,
      text: `Hello ${name},\n\nThank you for reaching out to AdsProWeb! We have received your message and our team will get back to you shortly.\n\nBest Regards,\nAdsProWeb Team\nhttps://adsproweb.com`,
    };

    await transporter.sendMail(adminMailOptions);
    await transporter.sendMail(customerMailOptions);
    console.log("Emails sent successfully to admin and customer!");
    res.status(200).json({ success: true, message: 'Project request sent and saved successfully!' });
  } catch (error) {
    console.error('Error in project form:', error);
    res.status(500).json({ success: false, error: 'Failed to process project request.' });
  }
});

// Endpoint to fetch all messages for Admin Panel
app.get('/api/messages', async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ date: -1 });
    const projects = await Project.find().sort({ date: -1 });
    res.status(200).json({ success: true, contacts, projects });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch messages.' });
  }
});

// Delete Message API
app.delete('/api/messages/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Try to delete from Contact collection first
    let deleted = await Contact.findByIdAndDelete(id);
    
    // If not found in Contact, try Project (legacy data)
    if (!deleted) {
      deleted = await Project.findByIdAndDelete(id);
    }
    
    if (deleted) {
      res.json({ success: true, message: 'Message deleted successfully.' });
    } else {
      res.status(404).json({ success: false, error: 'Message not found.' });
    }
  } catch (err) {
    console.error('Delete Message Error:', err);
    res.status(500).json({ success: false, error: 'Server Error. Could not delete.' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
