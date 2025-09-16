import { useStripe, Elements, PaymentElement, useElements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useEffect, useState } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import { PRICING_TIERS } from "@shared/schema";

// Make sure to call `loadStripe` outside of a component's render to avoid
// recreating the `Stripe` object on every render.
const stripePromise = import.meta.env.VITE_STRIPE_PUBLIC_KEY 
  ? loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY)
  : null;

const SubscribeForm = ({ plan }: { plan: string }) => {
  const stripe = useStripe();
  const elements = useElements();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (!stripe || !elements) {
      setIsLoading(false);
      return;
    }

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/dashboard?success=true`,
      },
    });

    if (error) {
      toast({
        title: "Payment Failed",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Payment Successful",
        description: "You are subscribed!",
      });
    }
    setIsLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PaymentElement />
      <Button 
        type="submit" 
        className="w-full" 
        size="lg"
        disabled={!stripe || !elements || isLoading}
        data-testid="button-subscribe"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Processing...
          </>
        ) : (
          `Subscribe to ${plan}`
        )}
      </Button>
    </form>
  );
};

export default function Subscribe() {
  const [, setLocation] = useLocation();
  const [clientSecret, setClientSecret] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<string>("starter");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  // Check if Stripe is properly configured
  if (!stripePromise) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container max-w-4xl mx-auto px-6 py-8">
          <div className="flex items-center gap-4 mb-8">
            <Link href="/">
              <Button variant="ghost" size="sm" data-testid="button-back-home">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Home
              </Button>
            </Link>
          </div>
          
          <div className="flex items-center justify-center min-h-96">
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle className="text-center">Service Unavailable</CardTitle>
                <CardDescription className="text-center">
                  Payment processing is temporarily unavailable. Please try again later or contact support.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-center">
                <Button variant="outline" asChild>
                  <Link href="/">Return to Home</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Get plan from URL params
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const plan = urlParams.get('plan');
    if (plan && ['starter', 'pro'].includes(plan)) {
      setSelectedPlan(plan);
    }
  }, []);

  const initSubscription = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await apiRequest("POST", "/api/create-subscription", { plan: selectedPlan });
      const data = await response.json();
      
      if (!response.ok) {
        // Check for service configuration errors
        if (data.type === 'service_configuration_error' || data.type === 'service_unavailable') {
          setError('Payment processing is currently unavailable. Please contact support.');
        } else {
          setError(data.error || 'Failed to initialize payment. Please try again.');
        }
        return;
      }
      
      setClientSecret(data.clientSecret);
    } catch (error) {
      console.error('Subscription error:', error);
      setError('Failed to initialize payment. Please try again.');
      toast({
        title: "Error",
        description: "Failed to initialize payment. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    initSubscription();
  }, [selectedPlan]);

  const planDetails = selectedPlan === 'pro' ? PRICING_TIERS.PRO : PRICING_TIERS.STARTER;

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container max-w-4xl mx-auto px-6 py-8">
          <div className="flex items-center gap-4 mb-8">
            <Link href="/">
              <Button variant="ghost" size="sm" data-testid="button-back-home">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Home
              </Button>
            </Link>
          </div>
          
          <div className="flex items-center justify-center min-h-96">
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle className="text-center">Payment Setup Failed</CardTitle>
                <CardDescription className="text-center">
                  {error}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-center space-y-4">
                <Button 
                  variant="outline" 
                  onClick={initSubscription}
                  data-testid="button-retry"
                >
                  Try Again
                </Button>
                <Button variant="ghost" asChild>
                  <Link href="/">Return to Home</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Show loading state
  if (isLoading || !clientSecret) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container max-w-4xl mx-auto px-6 py-8">
          <div className="flex items-center gap-4 mb-8">
            <Link href="/">
              <Button variant="ghost" size="sm" data-testid="button-back-home">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Home
              </Button>
            </Link>
          </div>
          
          <div className="flex items-center justify-center min-h-96">
            <div className="text-center space-y-4">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-ai-accent" />
              <h2 className="text-xl font-semibold">Setting up your subscription...</h2>
              <p className="text-muted-foreground">Please wait while we prepare your payment.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-home">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Plan Summary */}
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">Complete Your Subscription</h1>
              <p className="text-muted-foreground">
                You're about to subscribe to the {planDetails.name} plan
              </p>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">{planDetails.name} Plan</CardTitle>
                  {selectedPlan === 'starter' && (
                    <Badge variant="secondary">Most Popular</Badge>
                  )}
                </div>
                <CardDescription>
                  ${planDetails.price}/month • {planDetails.monthlyCredits} credits per month
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {planDetails.features.map((feature, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-ai-accent mt-2 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="border-ai-accent/20 bg-ai-accent/5">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-2">What happens next?</h3>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  <li>• Your subscription starts immediately</li>
                  <li>• Credits reset monthly on your billing date</li>
                  <li>• Cancel anytime from your account settings</li>
                  <li>• Full refund within 14 days</li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Payment Form */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Payment Information</CardTitle>
                <CardDescription>
                  Secure payment powered by Stripe
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Elements stripe={stripePromise} options={{ clientSecret }}>
                  <SubscribeForm plan={planDetails.name} />
                </Elements>
              </CardContent>
            </Card>

            <div className="text-center text-xs text-muted-foreground">
              <p>
                By subscribing, you agree to our{" "}
                <a href="/terms" className="underline hover:text-foreground">Terms of Service</a>{" "}
                and{" "}
                <a href="/privacy" className="underline hover:text-foreground">Privacy Policy</a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}