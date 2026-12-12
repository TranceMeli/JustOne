using Microsoft.AspNetCore.Identity;

namespace JustOne.Entities
{
    public class ApplicationUser : IdentityUser
    {
        public string FirstName { get; set; } = string.Empty;
        public string LastName { get; set; } = string.Empty;

        // Privacy defaults - see SettingsController. Both default to the pre-existing
        // behaviour (everyone could comment, every guestbook entry was visible to everyone).
        public bool AllowComments { get; set; } = true;
        public bool GuestbookVisible { get; set; } = true;
    }
}
