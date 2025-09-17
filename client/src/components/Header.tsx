import { Button } from "@/components/ui/button"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Moon, Sun, Wand2, LogOut, User as UserIcon, CreditCard, Crown, Zap } from "lucide-react"
import { useTheme } from "./ThemeProvider"
import { useAuth } from "@/hooks/useAuth"
import type { User } from "@shared/schema"
import { Link } from "wouter"

export default function Header() {
  const { theme, setTheme } = useTheme()
  const { user, isAuthenticated, isLoading } = useAuth()
  
  const typedUser = user as User | undefined

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }

  const getPlanBadge = (plan: string) => {
    switch (plan?.toLowerCase()) {
      case 'pro':
        return { 
          label: 'Pro', 
          variant: 'default' as const, 
          icon: Crown,
          className: 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white'
        }
      case 'starter':
        return { 
          label: 'Starter', 
          variant: 'secondary' as const, 
          icon: Zap,
          className: 'bg-gradient-to-r from-blue-500 to-purple-500 text-white'
        }
      default:
        return { 
          label: 'Free', 
          variant: 'outline' as const, 
          icon: null,
          className: ''
        }
    }
  }

  const planInfo = typedUser ? getPlanBadge(typedUser.plan) : null

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between max-w-6xl mx-auto px-6">
        <Button variant="ghost" className="flex items-center gap-2 p-0" data-testid="link-home" asChild>
          <Link href="/">
            <div className="h-8 w-8 rounded-md bg-gradient-to-br from-ai-gradient-start to-ai-gradient-end flex items-center justify-center">
              <Wand2 className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-xl">PicPerf.ai</span>
          </Link>
        </Button>
        
        <nav className="hidden md:flex items-center gap-6">
          <Button variant="ghost" className="text-sm font-medium text-muted-foreground hover:text-foreground p-0 h-auto" data-testid="link-features" asChild>
            <Link href="/#features">Features</Link>
          </Button>
          <Button variant="ghost" className="text-sm font-medium text-muted-foreground hover:text-foreground p-0 h-auto" data-testid="link-pricing" asChild>
            <Link href="/#pricing">Pricing</Link>
          </Button>
          <Button variant="ghost" className="text-sm font-medium text-muted-foreground hover:text-foreground p-0 h-auto" data-testid="link-examples" asChild>
            <Link href="/#examples">Examples</Link>
          </Button>
        </nav>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            data-testid="button-theme-toggle"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>
          
          {!isLoading && (
            isAuthenticated ? (
              <div className="flex items-center gap-3">
                {/* Plan Badge - visible at all times */}
                {planInfo && (
                  <Badge 
                    variant={planInfo.variant} 
                    className={`flex items-center gap-1 ${planInfo.className}`}
                    data-testid="badge-user-plan"
                  >
                    {planInfo.icon && <planInfo.icon className="h-3 w-3" />}
                    {planInfo.label}
                  </Badge>
                )}
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="flex items-center gap-2" data-testid="button-user-menu">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={typedUser?.profileImageUrl || undefined} />
                        <AvatarFallback>
                          {typedUser?.firstName?.[0]}{typedUser?.lastName?.[0]}
                        </AvatarFallback>
                      </Avatar>
                      <span className="hidden md:block">
                        {typedUser?.firstName} {typedUser?.lastName}
                      </span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <div className="px-2 py-2">
                      <p className="text-sm font-medium">{typedUser?.firstName} {typedUser?.lastName}</p>
                      <p className="text-xs text-muted-foreground">{typedUser?.email}</p>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/process" className="flex items-center gap-2" data-testid="link-studio">
                        <Wand2 className="h-4 w-4" />
                        Studio
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/subscription-billing" className="flex items-center gap-2" data-testid="link-subscription-billing">
                        <CreditCard className="h-4 w-4" />
                        Subscription & Billing
                      </Link>
                    </DropdownMenuItem>
                    {typedUser?.plan === 'free' && (
                      <DropdownMenuItem asChild>
                        <Link href="/subscribe" className="flex items-center gap-2 text-ai-accent" data-testid="link-upgrade">
                          <Crown className="h-4 w-4" />
                          Upgrade Plan
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <a href="/api/logout" className="flex items-center gap-2" data-testid="link-logout">
                        <LogOut className="h-4 w-4" />
                        Sign Out
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <>
                <Button 
                  variant="outline" 
                  data-testid="button-sign-in"
                  asChild
                >
                  <a href="/api/login">Sign In</a>
                </Button>
                <Button 
                  className="bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end" 
                  data-testid="button-get-started"
                  asChild
                >
                  <a href="/api/login">Get Started</a>
                </Button>
              </>
            )
          )}
        </div>
      </div>
    </header>
  )
}