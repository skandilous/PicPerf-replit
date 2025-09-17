import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { useAuth } from "@/hooks/useAuth";
import Header from "@/components/Header";
import LandingPage from "@/pages/LandingPage";
import ImageProcessor from "@/pages/ImageProcessor";
import Subscribe from "@/pages/Subscribe";
import SubscriptionBilling from "@/pages/SubscriptionBilling";
import NotFound from "@/pages/not-found";

function HomeRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  
  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }
  
  // Redirect authenticated users to image processing page
  if (isAuthenticated) {
    return <Redirect to="/process" />;
  }
  
  // Show landing page for unauthenticated users
  return <LandingPage />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomeRoute} />
      <Route path="/process" component={ImageProcessor} />
      <Route path="/subscribe" component={Subscribe} />
      <Route path="/subscription-billing" component={SubscriptionBilling} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="picperf-theme">
        <TooltipProvider>
          <div className="min-h-screen bg-background">
            <Header />
            <Router />
            <Toaster />
          </div>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
