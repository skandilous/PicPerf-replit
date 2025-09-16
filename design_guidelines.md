# PicPerf.ai Design Guidelines

## Design Approach
**Reference-Based Approach** - Drawing inspiration from premium SaaS platforms like Linear, Notion, and specialized AI tools like Remove.bg and Canva. This AI-powered e-commerce tool requires sophisticated visual appeal while maintaining professional utility.

## Core Design Elements

### Color Palette
**Primary Colors:**
- Brand Primary: 240 100% 12% (Deep navy for trust and professionalism)
- Brand Secondary: 240 15% 95% (Light gray-blue for backgrounds)

**Accent Colors:**
- AI Accent: 270 100% 65% (Purple for AI features and magic moments)
- Success: 150 60% 50% (Green for completed processes)
- Warning: 35 90% 60% (Orange for limits/credits)

**Dark Mode:**
- Background: 240 15% 8%
- Surface: 240 10% 12%
- Text Primary: 0 0% 95%

### Typography
- **Primary Font:** Inter (Google Fonts) - Clean, modern, excellent for UI
- **Display Font:** Inter (weights 400, 500, 600, 700)
- **Body Text:** 16px base size, 500 weight for emphasis
- **Headings:** 600-700 weight, tight letter spacing

### Layout System
**Spacing Units:** Tailwind units of 2, 4, 6, 8, 12, 16, 24
- Consistent 8px grid system
- Generous whitespace for premium feel
- Maximum content width: 1200px

### Visual Treatment
**Gradients:**
- Hero gradient: 240 100% 12% to 270 80% 20% (navy to purple)
- Feature highlights: Subtle 240 15% 96% to 270 15% 98%
- Button gradients: 270 100% 65% to 280 100% 70%

**Background Treatments:**
- Subtle dot patterns in hero section
- Glass morphism effects for floating elements
- Soft shadows with purple tints

## Component Library

### Navigation
- Clean header with logo, navigation links, and prominent CTA
- Sticky navigation with backdrop blur
- Mobile hamburger menu with slide-out drawer

### Hero Section
- Split layout: compelling headline + feature demo
- Animated upload zone showing drag-and-drop functionality
- Before/after image slider demonstrating AI capabilities
- Gradient background with subtle geometric patterns

### Feature Sections
- Three-column grid showcasing AI removal, backgrounds, formats
- Interactive preview cards with hover states
- Icon + headline + description pattern
- Alternating left/right layouts for visual rhythm

### Pricing Section
- Three-tier card layout with purple accent on Pro plan
- Clear feature comparison
- Credit-based pricing clearly displayed
- Subtle animations on hover

### Forms & Inputs
- Rounded corners (8px)
- Focus states with purple accent
- Proper dark mode contrast
- Upload zones with dashed borders and purple accents

### Dashboard Components
- Clean sidebar navigation
- Progress indicators for AI processing
- Image gallery with grid layout
- Download buttons with success states

## Images
**Hero Image:** Large before/after comparison slider showing product photo transformation (studio white background)
**Feature Images:** 
- AI background removal demo
- Template gallery preview
- Format comparison examples
**Process Illustrations:** Simple icons showing upload → AI → download workflow

## Key Interactions
- Smooth transitions (200-300ms)
- Micro-animations for upload states
- Loading spinners with brand colors
- Success confirmations with gentle celebrations
- Minimal hover effects focusing on functionality

## AI Technology Integration
**Gemini 2.5 Flash Image (Nano-Banana)** powers our image processing:
- Background removal and replacement
- Multi-image composition and blending
- Style transfer and enhancement
- Real-time iterative editing with natural language prompts
- Character consistency across edits

## Special Considerations
- Emphasize the "AI magic" through purple accents and smooth transitions
- Professional e-commerce focus through clean, trustworthy design
- Premium positioning through generous spacing and quality typography
- Mobile-first responsive design for on-the-go usage
- Integration with Google's state-of-the-art image editing capabilities