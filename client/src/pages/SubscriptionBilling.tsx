import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Calendar, CreditCard, User, Package, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { User as UserType } from "@shared/schema";
import { PRICING_TIERS } from "@shared/schema";

interface SubscriptionData {
  subscription?: {
    id: string;
    status: string;
    current_period_start: number;
    current_period_end: number;
    cancel_at_period_end: boolean;
  };
  usage: {
    count: number;
    limit: number;
    periodStart: string;
    periodEnd: string;
  };
}

export default function SubscriptionBilling() {
  const { user, isAuthenticated } = useAuth();
  const typedUser = user as UserType | undefined;

  // Fetch subscription data
  const { data: subscriptionData, isLoading } = useQuery<SubscriptionData>({
    queryKey: ["/api/subscription/details"],
    enabled: isAuthenticated,
  });

  // Create billing portal session
  const billingPortalMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/create-billing-portal-session");
      return await res.json();
    },
    onSuccess: (data) => {
      window.location.href = data.url;
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to open billing portal",
        variant: "destructive",
      });
    },
  });

  // Upgrade/downgrade subscription
  const updateSubscriptionMutation = useMutation({
    mutationFn: async ({ plan }: { plan: string }) => {
      const res = await apiRequest("POST", "/api/update-subscription", { plan });
      return await res.json();
    },
    onSuccess: (data) => {
      if (data.redirectToCheckout) {
        // For upgrades, redirect to subscription creation flow
        window.location.href = `/subscribe?plan=${data.plan || 'starter'}`;
      } else {
        queryClient.invalidateQueries({ queryKey: ["/api/subscription/details"] });
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        toast({
          title: "Success",
          description: data.message || "Subscription updated successfully",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Error", 
        description: error.message || "Failed to update subscription",
        variant: "destructive",
      });
    },
  });

  const currentPlan = typedUser?.plan || 'free';
  const pricingTiersArray = Object.values(PRICING_TIERS);
  const currentTier = pricingTiersArray.find(tier => tier.id === currentPlan);
  const subscription = subscriptionData?.subscription;
  const usage = subscriptionData?.usage;

  const formatDate = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long', 
      day: 'numeric'
    });
  };

  const getStatusColor = (status?: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'canceled': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'past_due': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Authentication Required</CardTitle>
            <CardDescription>Please sign in to manage your subscription</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.href = '/api/login'}>
              Sign In
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto py-8 px-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Subscription & Billing</h1>
          <p className="text-muted-foreground">
            Manage your subscription, view usage, and update billing information
          </p>
        </div>

        <div className="grid gap-6">
          {/* Current Plan */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    Current Plan
                  </CardTitle>
                  <CardDescription>Your active subscription plan</CardDescription>
                </div>
                {subscription && (
                  <Badge className={getStatusColor(subscription.status)}>
                    {subscription.status}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xl font-semibold capitalize">{currentTier?.name}</h3>
                  <p className="text-2xl font-bold">
                    {currentTier?.price === 0 ? 'Free' : `$${currentTier?.price}`}
                    {currentTier?.price !== 0 && <span className="text-base font-normal text-muted-foreground">/month</span>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Credits per month</p>
                  <p className="text-lg font-semibold">{currentTier?.monthlyCredits}</p>
                </div>
              </div>

              {subscription && subscription.current_period_end && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
                  <Calendar className="h-4 w-4" />
                  {subscription.cancel_at_period_end ? (
                    <span>Expires on {formatDate(subscription.current_period_end)}</span>
                  ) : (
                    <span>Renews on {formatDate(subscription.current_period_end)}</span>
                  )}
                </div>
              )}

              <div className="flex gap-2">
                <Button 
                  variant="outline"
                  onClick={() => billingPortalMutation.mutate()}
                  disabled={billingPortalMutation.isPending}
                  data-testid="button-billing-portal"
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  {billingPortalMutation.isPending ? "Opening..." : "Manage Billing"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Usage */}
          <Card>
            <CardHeader>
              <CardTitle>Usage This Month</CardTitle>
              <CardDescription>Your current usage for this billing period</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center text-muted-foreground">Loading usage data...</div>
              ) : usage ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-muted-foreground">Images processed</span>
                    <span className="font-semibold">
                      {usage.count} / {usage.limit === -1 ? 'Unlimited' : usage.limit}
                    </span>
                  </div>
                  {usage.limit > 0 && (
                    <div className="w-full bg-muted rounded-full h-2">
                      <div 
                        className="bg-primary rounded-full h-2 transition-all"
                        style={{ width: `${Math.min((usage.count / usage.limit) * 100, 100)}%` }}
                      />
                    </div>
                  )}
                  {usage.periodStart && usage.periodEnd && (
                    <p className="text-xs text-muted-foreground mt-2">
                      Period: {new Date(usage.periodStart).toLocaleDateString()} - {new Date(usage.periodEnd).toLocaleDateString()}
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-center text-muted-foreground">No usage data available</div>
              )}
            </CardContent>
          </Card>

          {/* Plan Options */}
          <Card>
            <CardHeader>
              <CardTitle>Available Plans</CardTitle>
              <CardDescription>Upgrade or downgrade your subscription</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {pricingTiersArray.map((tier) => (
                  <div key={tier.id} className={`flex items-center justify-between p-4 border rounded-lg ${
                    tier.id === currentPlan ? 'border-primary bg-primary/5' : 'border-border'
                  }`}>
                    <div>
                      <h4 className="font-semibold capitalize">{tier.name}</h4>
                      <p className="text-sm text-muted-foreground">
                        {tier.monthlyCredits} credits per month
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-bold">
                          {tier.price === 0 ? 'Free' : `$${tier.price}/mo`}
                        </p>
                      </div>
                      {tier.id === currentPlan ? (
                        <Badge variant="default">Current</Badge>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => updateSubscriptionMutation.mutate({ plan: tier.id })}
                          disabled={updateSubscriptionMutation.isPending}
                          data-testid={`button-${tier.id}-plan`}
                        >
                          {tier.price > (currentTier?.price || 0) ? (
                            <>
                              <ArrowUpRight className="h-4 w-4 mr-1" />
                              Upgrade
                            </>
                          ) : (
                            <>
                              <ArrowDownRight className="h-4 w-4 mr-1" />
                              Downgrade
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}