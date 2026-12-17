// Stable permission IDs. Planned entries are not operational API capabilities.
export const permissionGroups = [
  {
    "name": "User Management",
    "planned": false,
    "items": [
      {
        "key": "users.list",
        "label": "View registered users"
      },
      {
        "key": "users.profile.read",
        "label": "View user profiles"
      },
      {
        "key": "users.approve",
        "label": "Approve / reject access requests"
      },
      {
        "key": "users.invite",
        "label": "Invite users"
      },
      {
        "key": "users.lifecycle",
        "label": "Suspend / reactivate users"
      },
      {
        "key": "users.assign",
        "label": "Assign roles and scope"
      }
    ]
  },
  {
    "name": "Feedback & Guides",
    "planned": false,
    "items": [
      {
        "key": "feedback.read",
        "label": "View feedback"
      },
      {
        "key": "guides.read",
        "label": "View guides"
      },
      {
        "key": "guides.manage",
        "label": "Manage guides"
      }
    ]
  },
  {
    "name": "Quran Distribution",
    "planned": true,
    "items": [
      {
        "key": "Q01",
        "label": "Dashboard"
      },
      {
        "key": "Q02",
        "label": "View requests"
      },
      {
        "key": "Q03",
        "label": "Register requests"
      },
      {
        "key": "Q04",
        "label": "Edit requests"
      },
      {
        "key": "Q05",
        "label": "Assign to stockists"
      },
      {
        "key": "Q06",
        "label": "Assign to volunteers"
      },
      {
        "key": "Q07",
        "label": "Confirm delivery"
      },
      {
        "key": "Q08",
        "label": "Cancel / reassign"
      },
      {
        "key": "Q09",
        "label": "Pending deliveries"
      },
      {
        "key": "Q10",
        "label": "Completed deliveries"
      },
      {
        "key": "Q11",
        "label": "Contact recipients"
      },
      {
        "key": "Q12",
        "label": "Distribution reports"
      }
    ]
  },
  {
    "name": "Stock & Inventory",
    "planned": true,
    "items": [
      {
        "key": "S01",
        "label": "Dashboard"
      },
      {
        "key": "S02",
        "label": "View stock"
      },
      {
        "key": "S03",
        "label": "Manage stockists"
      },
      {
        "key": "S04",
        "label": "Appoint prime stockists"
      },
      {
        "key": "S05",
        "label": "Receive stock"
      },
      {
        "key": "S06",
        "label": "Allocate stock"
      },
      {
        "key": "S07",
        "label": "Transfer stock"
      },
      {
        "key": "S08",
        "label": "Request replenishment"
      },
      {
        "key": "S09",
        "label": "Approve replenishment"
      },
      {
        "key": "S10",
        "label": "Confirm stock receipt"
      },
      {
        "key": "S11",
        "label": "Stock adjustment"
      },
      {
        "key": "S12",
        "label": "Movement history"
      },
      {
        "key": "S13",
        "label": "Stock reports"
      }
    ]
  },
  {
    "name": "Street Dawa",
    "planned": true,
    "items": [
      {
        "key": "D01",
        "label": "Dashboard"
      },
      {
        "key": "D02",
        "label": "Create events"
      },
      {
        "key": "D03",
        "label": "Edit events"
      },
      {
        "key": "D04",
        "label": "Activate / close events"
      },
      {
        "key": "D05",
        "label": "Assign volunteers"
      },
      {
        "key": "D06",
        "label": "Allocate stock"
      },
      {
        "key": "D07",
        "label": "Request additional stock"
      },
      {
        "key": "D08",
        "label": "Register recipients"
      },
      {
        "key": "D09",
        "label": "Confirm distribution"
      },
      {
        "key": "D10",
        "label": "Return unused stock"
      },
      {
        "key": "D11",
        "label": "Event reports"
      }
    ]
  },
  {
    "name": "Darul Aman",
    "planned": true,
    "items": [
      {
        "key": "H01",
        "label": "Dashboard"
      },
      {
        "key": "H02",
        "label": "Register beneficiaries"
      },
      {
        "key": "H03",
        "label": "Manage beneficiaries"
      },
      {
        "key": "H04",
        "label": "Admission requests"
      },
      {
        "key": "H05",
        "label": "Admission approval"
      },
      {
        "key": "H06",
        "label": "Daily activities"
      },
      {
        "key": "H07",
        "label": "Visitor management"
      },
      {
        "key": "H08",
        "label": "Staff management"
      },
      {
        "key": "H09",
        "label": "Volunteer assignment"
      },
      {
        "key": "H10",
        "label": "Requirements and supplies"
      },
      {
        "key": "H11",
        "label": "Maintenance"
      },
      {
        "key": "H12",
        "label": "Reports"
      }
    ]
  },
  {
    "name": "Activities & Events",
    "planned": true,
    "items": [
      {
        "key": "A01",
        "label": "View activities"
      },
      {
        "key": "A02",
        "label": "Create activities"
      },
      {
        "key": "A03",
        "label": "Edit activities"
      },
      {
        "key": "A04",
        "label": "Assign volunteers"
      },
      {
        "key": "A05",
        "label": "Register participants"
      },
      {
        "key": "A06",
        "label": "Record attendance"
      },
      {
        "key": "A07",
        "label": "Submit reports"
      },
      {
        "key": "A08",
        "label": "Activity history"
      }
    ]
  },
  {
    "name": "Donations & Sponsorships",
    "planned": true,
    "items": [
      {
        "key": "F01",
        "label": "Dashboard"
      },
      {
        "key": "F02",
        "label": "View projects"
      },
      {
        "key": "F03",
        "label": "Create projects"
      },
      {
        "key": "F04",
        "label": "Register donations"
      },
      {
        "key": "F05",
        "label": "Verify donations"
      },
      {
        "key": "F06",
        "label": "Issue acknowledgements"
      },
      {
        "key": "F07",
        "label": "Own contributions"
      },
      {
        "key": "F08",
        "label": "Financial reports"
      }
    ]
  },
  {
    "name": "Reports & Administration",
    "planned": true,
    "items": [
      {
        "key": "R01",
        "label": "Consolidated dashboard"
      },
      {
        "key": "R02",
        "label": "User reports"
      },
      {
        "key": "R03",
        "label": "Distribution reports"
      },
      {
        "key": "R04",
        "label": "Inventory reports"
      },
      {
        "key": "R05",
        "label": "Activity reports"
      },
      {
        "key": "R06",
        "label": "Export Excel / PDF"
      },
      {
        "key": "R07",
        "label": "Operational audit logs"
      },
      {
        "key": "R10",
        "label": "Master data"
      }
    ]
  }
];
export const permissionKeys = permissionGroups.flatMap(group => group.items.map(item => item.key));
export const defaultPermissions = { ADMIN: [...permissionKeys], EXECUTIVE: ["Q01","Q02","Q03","Q07","Q08","Q09","Q11"], VOLUNTEER: ["Q03","Q07"], WELL_WISHER: [] as string[] };
