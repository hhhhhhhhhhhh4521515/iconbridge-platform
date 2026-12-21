variable "location" {
  description = "Azure region (docs/00-environment.md): only italynorth has both Container Apps and an unrestricted PostgreSQL B1ms on this subscription."
  type        = string
  default     = "italynorth"

  validation {
    condition     = contains(["italynorth", "germanywestcentral", "spaincentral", "austriaeast", "centralindia"], var.location)
    error_message = "The region must be one the subscription policy allows."
  }
}

variable "owner_tag" {
  description = "Value of the `owner` tag on every resource: a team name, never a person's address (the repository is public, and tags are readable by anyone with Reader on the subscription)."
  type        = string
  default     = "iconbridge-it"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,62}$", var.owner_tag))
    error_message = "owner_tag must be a lower-case name (letters, digits, hyphens), not an email address."
  }
}

variable "owner_email" {
  description = "Owner's address: budget alerts, alert emails and the first super admin of the site. Set in TF_VARS_PROD, never in a committed file."
  type        = string

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.owner_email))
    error_message = "owner_email must be an email address."
  }
}

variable "owner_object_id" {
  description = "Entra object id of the owner (az ad signed-in-user show --query id -o tsv). Gets the data roles Terraform needs on the vault and the file storage. Explicit, not \"whoever runs Terraform\": GitHub Actions runs it too (docs/adr/ADR-018-ci-cd.md)."
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", var.owner_object_id))
    error_message = "A GUID."
  }
}

variable "admin_ip_addresses" {
  description = "Public IPv4 addresses allowed to reach PostgreSQL from outside Azure (your workstation: curl -s https://api.ipify.org)."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for ip in var.admin_ip_addresses : can(cidrhost("${ip}/32", 0))])
    error_message = "Each entry is one IPv4 address, without a mask."
  }
}

variable "registry_type" {
  description = "\"acr\": Azure Container Registry Standard (free 12 months on this subscription). \"ghcr\": GitHub Container Registry, after the free period."
  type        = string
  default     = "acr"

  validation {
    condition     = contains(["acr", "ghcr"], var.registry_type)
    error_message = "registry_type is \"acr\" or \"ghcr\"."
  }
}

variable "ghcr_owner" {
  description = "registry_type = ghcr: GitHub user or organisation owning the images."
  type        = string
  default     = ""
}

variable "ghcr_username" {
  description = "registry_type = ghcr: GitHub account of the read-only pull token (the token goes in Key Vault)."
  type        = string
  default     = ""
}

variable "enable_budget" {
  description = "Monthly budget with email alerts on the resource group. Budgets are available on this offer (docs/00-environment.md)."
  type        = bool
  default     = true
}

variable "budget_amount" {
  description = "Monthly budget in USD: 40 since the apps keep a warm replica each (ADR-022)."
  type        = number
  default     = 40

  validation {
    condition     = var.budget_amount > 0 && var.budget_amount <= 100
    error_message = "Between 0 and 100 USD."
  }
}

variable "budget_start_date" {
  description = "First day of the first budget month, RFC 3339 (e.g. 2026-10-01T00:00:00Z)."
  type        = string
  default     = "2026-10-01T00:00:00Z"

  validation {
    condition     = can(regex("^\\d{4}-\\d{2}-01T00:00:00Z$", var.budget_start_date))
    error_message = "The first day of a month at midnight UTC, e.g. 2026-10-01T00:00:00Z."
  }
}

variable "enable_custom_domain" {
  description = "Serve the web app on custom_domain (and custom_domain_aliases) with free managed certificates. Their DNS records (output dns_records) must exist first."
  type        = bool
  default     = false
}

variable "custom_domain" {
  description = "Main address of the site, an apex domain such as example.com (A record to the environment). Set it before enable_custom_domain to get the DNS records."
  type        = string
  default     = ""

  validation {
    condition     = var.custom_domain == "" || can(regex("^([a-z0-9-]+\\.)+[a-z]{2,}$", var.custom_domain))
    error_message = "A host name such as example.com."
  }
}

variable "custom_domain_aliases" {
  description = "Other names of the site, each a CNAME to the web app (e.g. www.example.com): they get a certificate and the web app redirects them to custom_domain."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for alias in var.custom_domain_aliases : can(regex("^([a-z0-9-]+\\.)+[a-z]{2,}$", alias))])
    error_message = "Host names such as www.example.com."
  }
}

variable "email_domain" {
  description = "Domain the emails are sent from, e.g. example.com. Azure creates it unverified and gives its DNS records (output dns_records). Empty: the Azure-managed domain only."
  type        = string
  default     = ""

  validation {
    condition     = var.email_domain == "" || can(regex("^([a-z0-9-]+\\.)+[a-z]{2,}$", var.email_domain))
    error_message = "A domain such as example.com."
  }
}

variable "use_email_domain" {
  description = "Send from noreply@<email_domain> (display name mail_display_name). Only after the domain is verified (docs/DEPLOYMENT.md, \"Email on the site's domain\")."
  type        = bool
  default     = false

  validation {
    condition     = !var.use_email_domain || var.email_domain != ""
    error_message = "use_email_domain needs email_domain."
  }
}

variable "mail_display_name" {
  description = "Display name of the sender: set by Terraform on noreply@<email_domain>; on DoNotReply@<Azure-managed domain> it is set once with az (docs/DEPLOYMENT.md)."
  type        = string
  default     = "IconBridge Recruitment"
}

variable "email_hourly_quota" {
  description = "Emails Azure accepts per hour for the subscription (job alerts use at most half). Null: 10 with the Azure-managed domain (cannot be raised), 100 with a verified custom domain (Azure's starting limit); set it after Azure raises the limit."
  type        = number
  default     = null
  nullable    = true

  validation {
    condition     = var.email_hourly_quota == null || try(var.email_hourly_quota >= 2, false)
    error_message = "At least 2, so job alerts get at least one email an hour."
  }
}

variable "trust_proxy_hops" {
  description = "Proxies that add themselves to X-Forwarded-For before the API: the ingress of the web app and the web app itself. Check it after the first deployment (docs/DEPLOYMENT.md)."
  type        = number
  default     = 2

  validation {
    condition     = var.trust_proxy_hops >= 0 && var.trust_proxy_hops <= 5
    error_message = "Between 0 and 5."
  }
}

variable "api_size" {
  description = "API container: 0.5 vCPU / 1 GiB, scale 1 to 2 (one warm replica, no cold start: ADR-022)."
  type = object({
    cpu          = number
    memory       = string
    min_replicas = number
    max_replicas = number
  })
  default = { cpu = 0.5, memory = "1Gi", min_replicas = 1, max_replicas = 2 }

  validation {
    condition     = var.api_size.max_replicas <= 2 && var.api_size.min_replicas >= 0
    error_message = "At most 2 replicas: the environment's core quota is small."
  }
}

variable "web_size" {
  description = "Web container: 0.25 vCPU / 0.5 GiB, scale 1 to 2 (one warm replica: ADR-022). Measured 244 MB on average and 301 MB at most over 30 days; halving the size halves its cost (ADR-029)."
  type = object({
    cpu          = number
    memory       = string
    min_replicas = number
    max_replicas = number
  })
  default = { cpu = 0.25, memory = "0.5Gi", min_replicas = 1, max_replicas = 2 }

  validation {
    condition     = var.web_size.max_replicas <= 2 && var.web_size.min_replicas >= 0
    error_message = "At most 2 replicas."
  }
}

variable "enable_availability_tests" {
  description = "Availability tests (home page, /api/health/ready) every 15 minutes with their alert. Off: each test wakes the apps from zero, about 25-30 USD a month of compute (ADR-019). Turn on briefly to check them, or for good with a warm replica."
  type        = bool
  default     = false
}

variable "database_auth" {
  description = "How the apps sign in to PostgreSQL: password (DATABASE_URL with the administrator password) or entra (tokens of the managed identity, ADR-026). Switch to entra only once the deployed images support it."
  type        = string
  default     = "password"

  validation {
    condition     = contains(["password", "entra"], var.database_auth)
    error_message = "password or entra."
  }
}

variable "database_password_auth" {
  description = "Password sign-in on PostgreSQL. Set to false once the apps run on Entra tokens (ADR-026, decision 4); to roll back to database_auth = password, turn it on first."
  type        = bool
  default     = true

  validation {
    condition     = var.database_password_auth || var.database_auth == "entra"
    error_message = "Password sign-in can only be off with database_auth = \"entra\": the apps would lose the database."
  }
}
