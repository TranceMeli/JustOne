using JustOne.Data;
using JustOne.Entities;
using JustOne.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace JustOne.Controllers;

[ApiController]
[Route("api/guestbook")]
[Authorize]
public class GuestbookController(AppDbContext db) : ControllerBase
{
    private const int MaxEntries = 100;

    private string UserId => User.FindFirstValue(JwtRegisteredClaimNames.Sub)!;

    // Public guestbook: every logged-in user sees the newest entries of everyone - except
    // authors this viewer has blocked or muted (SafetyController), or who made their own
    // entries private (SettingsController) - unless the viewer is that author themselves.
    [HttpGet]
    public async Task<IActionResult> GetEntries()
    {
        var hidden = await HiddenAuthorIdsAsync();

        var rows = await db.GuestbookEntries
            .Where(e => !hidden.Contains(e.UserId))
            .Join(db.Users, e => e.UserId, u => u.Id,
                (e, u) => new { e.Id, e.Message, e.CreatedAt, e.UserId, u.FirstName, u.LastName, u.Email, u.GuestbookVisible })
            .Where(r => r.GuestbookVisible || r.UserId == UserId)
            .OrderByDescending(r => r.CreatedAt)
            .Take(MaxEntries)
            .ToListAsync();

        var entries = rows.Select(r => new GuestbookEntryResponse(
            r.Id, r.Message, r.CreatedAt, r.UserId, UserNames.Display(r.FirstName, r.LastName, r.Email), r.UserId == UserId));

        return Ok(entries);
    }

    [HttpPost]
    public async Task<IActionResult> CreateEntry(CreateGuestbookEntryRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest("Message must not be empty.");
        }

        var author = await db.Users.FindAsync(UserId);
        if (author is null)
        {
            return Unauthorized();
        }

        var entry = new GuestbookEntry
        {
            UserId = UserId,
            Message = request.Message.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        db.GuestbookEntries.Add(entry);
        await db.SaveChangesAsync();

        return Ok(new GuestbookEntryResponse(
            entry.Id, entry.Message, entry.CreatedAt, UserId, UserNames.Display(author.FirstName, author.LastName, author.Email), true));
    }

    private async Task<HashSet<string>> HiddenAuthorIdsAsync()
    {
        var blocked = db.UserBlocks.Where(b => b.BlockerId == UserId).Select(b => b.BlockedId);
        var muted = db.UserMutes.Where(m => m.MuterId == UserId).Select(m => m.MutedId);
        return (await blocked.Union(muted).ToListAsync()).ToHashSet();
    }
}
