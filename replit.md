# PicPerf.ai

## Overview

PicPerf.ai is an AI-powered SaaS platform that helps e-commerce sellers create studio-quality product photos through automated background removal and AI-enhanced backgrounds. The platform provides a freemium model with tiered pricing (Free, Pro, Unlimited) and supports various e-commerce platforms like Amazon, Etsy, and Instagram with automatic resizing and optimization.

The application is built as a full-stack TypeScript solution with a React frontend, Express.js backend, and PostgreSQL database. It integrates with Google's Gemini AI for image processing and includes comprehensive user management, billing integration, and a modern UI component system.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript, using Vite as the build tool
- **Routing**: Wouter for client-side routing with pages for landing, image processing, and error handling
- **UI Components**: Comprehensive component system built on Radix UI primitives with shadcn/ui styling
- **Styling**: Tailwind CSS with custom design system featuring purple/navy color scheme and Inter typography
- **State Management**: TanStack Query (React Query) for server state management and caching
- **Theme System**: Light/dark mode support with CSS custom properties

### Backend Architecture
- **Runtime**: Node.js with Express.js server framework
- **Database ORM**: Drizzle ORM with PostgreSQL as the primary database
- **File Processing**: Multer for handling multipart file uploads (images up to 10MB)
- **API Structure**: RESTful endpoints with centralized route registration and error handling middleware
- **Image Processing**: Integration with Google Gemini 2.5 Flash Image Preview for AI-powered image enhancement

### Database Design
- **Users Table**: Basic authentication with username/password fields
- **Image Processing Jobs Table**: Tracks image processing requests with status, metadata, and file references
- **Schema Management**: Drizzle Kit for migrations and schema management with Zod validation

### Authentication & Authorization
- **Current State**: Basic user schema prepared but authentication not fully implemented
- **Planned Features**: Email/password login with potential Google OAuth integration
- **Session Management**: Designed to use cookies for session persistence

### AI Image Processing Pipeline
- **Primary AI Service**: Google Gemini AI for background removal and enhancement
- **Processing Flow**: Upload → Validation → AI Processing → Storage → Download
- **Job Tracking**: Asynchronous processing with status tracking (pending, processing, completed, failed)
- **File Handling**: Base64 encoding for AI API integration with buffer management

### Payment & Billing Integration
- **Payment Processor**: Stripe integration with React Stripe.js components
- **Subscription Tiers**: 
  - Free: 10 images/month
  - Pro: $9.99/month for 50 images  
  - Unlimited: $29.99/month with API access
- **Usage Tracking**: Credit-based system with monthly quotas

## External Dependencies

### AI Services
- **Google Gemini AI**: Primary service for image processing using the 2.5 Flash Image Preview model
- **API Integration**: RESTful integration with base64 image encoding

### Database & Hosting
- **Neon Database**: PostgreSQL database service with connection pooling
- **Environment Configuration**: DATABASE_URL for database connections

### Payment Processing
- **Stripe**: Complete payment infrastructure with subscription management
- **Components**: React components for payment forms and checkout flows

### Email Services
- **SendGrid**: Email delivery service for transactional emails and notifications
- **Integration**: Server-side email sending capabilities

### Development Tools
- **Replit Integration**: Development environment with runtime error handling and cartographer plugins
- **Build Pipeline**: Vite for frontend bundling, ESBuild for backend compilation
- **Type Safety**: Comprehensive TypeScript configuration with strict mode enabled

### UI Component Libraries
- **Radix UI**: Headless UI primitives for accessibility and behavior
- **Lucide React**: Icon library with consistent iconography
- **Class Variance Authority**: Type-safe component variant system
- **React Hook Form**: Form handling with Zod validation integration