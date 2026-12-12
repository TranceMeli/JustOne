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
[Route("api/posts/{postId:int}/comments")]
[Authorize]
public class CommentsController(AppDbContext db) : ControllerBase
{
    private string UserId => User.FindFirstValue(JwtRegisteredClaimNames.Sub)!;

    [HttpGet]
    public async Task<IActionResult> GetComments(int postId)
    {
        var postExists = await db.Posts.AnyAsync(p => p.Id == postId);
        if (!postExists)
        {
            return NotFound("Post not found.");
        }

        // Hide authors the requester has blocked or muted - a mute is silent, a block is mutual
        // (see SafetyController); either way their old comments should stop showing up for you.
        var hidden = await HiddenAuthorIdsAsync();

        // Join against the Identity user table to show the author of each comment.
        var rows = await db.Comments
            .Where(c => c.PostId == postId && !hidden.Contains(c.UserId))
            .OrderBy(c => c.CreatedAt)
            .Join(db.Users, c => c.UserId, u => u.Id,
                (c, u) => new { c.Id, c.Message, c.CreatedAt, c.UserId, u.FirstName, u.LastName, u.Email })
            .ToListAsync();

        var comments = rows.Select(r => new CommentResponse(
            r.Id, r.Message, r.CreatedAt, r.UserId, UserNames.Display(r.FirstName, r.LastName, r.Email), r.UserId == UserId));

        return Ok(comments);
    }

    [HttpPost]
    public async Task<IActionResult> CreateComment(int postId, CreateCommentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest("Message must not be empty.");
        }

        var post = await db.Posts.FindAsync(postId);
        if (post is null)
        {
            return NotFound("Post not found.");
        }

        if (post.UserId != UserId)
        {
            // The post's owner blocked this commenter: blocking also withdraws the right to
            // comment on that person's posts, not just hides their existing ones.
            if (await db.UserBlocks.AnyAsync(b => b.BlockerId == post.UserId && b.BlockedId == UserId))
            {
                return StatusCode(403, new { reason = "blocked" });
            }

            // The post's owner turned comments off entirely (SettingsController) - nobody but
            // them can comment, regardless of blocks.
            var ownerAllowsComments = await db.Users.Where(u => u.Id == post.UserId).Select(u => u.AllowComments).FirstAsync();
            if (!ownerAllowsComments)
            {
                return StatusCode(403, new { reason = "commentsDisabled" });
            }
        }

        var author = await db.Users.FindAsync(UserId);
        if (author is null)
        {
            return Unauthorized();
        }

        var comment = new Comment
        {
            PostId = postId,
            UserId = UserId,
            Message = request.Message.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        db.Comments.Add(comment);
        await db.SaveChangesAsync();

        return Ok(new CommentResponse(
            comment.Id, comment.Message, comment.CreatedAt, UserId, UserNames.Display(author.FirstName, author.LastName, author.Email), true));
    }

    private async Task<HashSet<string>> HiddenAuthorIdsAsync()
    {
        var blocked = db.UserBlocks.Where(b => b.BlockerId == UserId).Select(b => b.BlockedId);
        var muted = db.UserMutes.Where(m => m.MuterId == UserId).Select(m => m.MutedId);
        return (await blocked.Union(muted).ToListAsync()).ToHashSet();
    }
}
