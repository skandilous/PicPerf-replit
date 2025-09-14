import Header from '@/components/Header'
import HeroSection from '@/components/HeroSection'
import FeaturesSection from '@/components/FeaturesSection'
import PricingSection from '@/components/PricingSection'
import EarlyAccessForm from '@/components/EarlyAccessForm'
import Footer from '@/components/Footer'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <HeroSection />
        <FeaturesSection />
        <PricingSection />
        <section id="early-access" className="py-20 lg:py-32 bg-muted/30">
          <div className="container max-w-6xl mx-auto px-6">
            <div className="text-center mb-12">
              <h2 className="text-3xl lg:text-5xl font-bold mb-4">
                Ready to transform your{" "}
                <span className="bg-gradient-to-r from-ai-gradient-start to-ai-accent bg-clip-text text-transparent">
                  product photos?
                </span>
              </h2>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                Join thousands of e-commerce sellers who trust PicPerf.ai for their product photography needs.
              </p>
            </div>
            <EarlyAccessForm />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}