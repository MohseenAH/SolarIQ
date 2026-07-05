# ☀️ SolarIQ – Smart Solar Energy Forecasting & Insights Dashboard

A smart solar energy prediction and monitoring system powered by Machine Learning to optimize solar panel performance and provide real-time insights through an interactive dashboard.

---

## 🚀 Key Features

- ☀️ Solar energy prediction using Machine Learning
- 🌤️ Real-time weather data integration
- 📍 Automatic location detection
- 📊 Interactive analytics dashboard
- 📈 Weather and solar energy visualization
- 🔔 Predictive alerts and recommendations
- 📱 Responsive and user-friendly interface
- ⚡ Fast and efficient performance

---

## 🛠️ Tech Stack

### Frontend
- React.js
- Vite
- Tailwind CSS
- JavaScript

### Backend
- Node.js
- Express.js

### Database
- MySQL

### Machine Learning
- Python
- Flask

---

## 📦 Installation

### Prerequisites

- Node.js v18+
- Python 3.8+
- MySQL Server

### Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/SolarIQ-final-year-project.git
cd SolarIQ-final-year-project
```

### Install Frontend Dependencies

```bash
cd client
npm install
```

### Install Backend Dependencies

```bash
cd ../server
npm install
```

### Install Machine Learning Dependencies

```bash
cd ../ml
pip install -r requirements.txt
```

---

## 🚀 Running the Project

### Start Frontend

```bash
cd client
npm run dev
```

Runs at:

```
http://localhost:5173
```

### Start Backend

```bash
cd server
npm run dev
```

Runs at:

```
http://localhost:5000
```

### Start Machine Learning Server

```bash
cd ml
python ml_server.py
```

Runs at:

```
http://localhost:5001
```

---

## ⚙️ Environment Variables

### Backend (.env)

```env
PORT=
NODE_ENV=
DB_HOST=
DB_USER=
DB_PASS=
DB_NAME=
JWT_SECRET=
ML_SERVER_URL=
```

### Frontend (.env)

```env
VITE_API_URL=
VITE_ML_API_URL=
```

### Machine Learning (.env)

```env
FLASK_ENV=
PORT=
MODEL_PATH=
DEBUG=
```

---

## 📁 Project Structure

```
SolarIQ-final-year-project
│
├── client/
├── server/
├── ml/
├── screenshots/
├── README.md
└── .gitignore
```

---

# 📸 Project Screenshots

## 🏠 Home Page

![Home](screenshots/1%20Home.jpg)

![Home](screenshots/1.1%20Home.jpg)

---

## 👤 User Registration

![Register](screenshots/1.3%20Home-Register.png)

---

## 🔐 User Login

![Login](screenshots/1.4%20Home-Login.png)

---

## 📊 Dashboard

![Dashboard](screenshots/2%20Dashboard.jpg)

---

## 📈 Dashboard with Solar Panel

![Dashboard](screenshots/2.1%20Dashboard%20-%20with%20Panel.jpg)

![Dashboard](screenshots/2.2%20Dashboard%20-%20with%20Panel.jpg)

![Dashboard](screenshots/2.3%20Dashboard%20-%20with%20Panel.jpg)

---

## 📉 Dashboard Analytics

![Analytics](screenshots/2.4%20Dashboard-Analytics%20-%20with%20Panel.jpg)

![Analytics](screenshots/2.5%20Dashboard-Analytics%20-%20with%20Panel.jpg)

---

## 🚨 Dashboard Alerts

![Alerts](screenshots/2.7%20Dashboard-Alerts%20with%20Panel.jpg)

---

## ⚙️ Setup

![Setup](screenshots/3%20Setup.jpg)

![Setup Date](screenshots/3.1%20Setup%20-%20Date.jpg)

![Setup Panel](screenshots/3.1%20Setup%20-%20Panel.jpg)

---

## ⚠️ Troubleshooting

### Database Connection Error

- Ensure MySQL Server is running.
- Verify your database credentials in the `.env` file.

### Port Already in Use

```bash
# Windows
netstat -ano | findstr :5000

taskkill /PID <PID> /F
```

### Module Not Found

```bash
rm -rf node_modules
npm install
```

---

## 🔮 Future Enhancements

- 🤖 Advanced AI Prediction Model
- 📱 Android & iOS Application
- ☁️ Cloud Deployment
- 📊 Monthly Report Generation
- 📧 Email Notifications
- 🔐 Enhanced User Authentication

---

## 🎓 Academic Information

**Project Title:** SolarIQ – Smart Solar Energy Forecasting & Insights Dashboard

**Department:** Computer Engineering

**University:** Savitribai Phule Pune University

**Academic Year:** 2026–27

---

## ❤️ Acknowledgements

Special thanks to our project guide, faculty members, and everyone who supported us throughout the development of this project.

---

<div align="center">

### ⭐ If you like this project, don't forget to star the repository!

**Made with ❤️ by the SolarIQ Team**

</div>