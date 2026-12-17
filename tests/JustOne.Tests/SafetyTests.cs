using System.Net;
using System.Net.Http.Json;
using JustOne.Models;
using JustOne.Tests.Infrastructure;
using static JustOne.Models.PostModels;

namespace JustOne.Tests;

// Reporting, blocking and muting (SafetyController) and how they feed back into comments
// and the guestbook.
[AllureParentSuite("Backend")]
[AllureFeature("Safety and privacy")]
[AllureSeverity(SeverityLevel.critical)]
public class SafetyTests(JustOneFactory factory) : IClassFixture<JustOneFactory>
{
    private async Task<int> CreatePostAsync(HttpClient client) =>
        (await (await client.PostAsync("/api/posts", ApiHelpers.TextForm("Something to react to"))).Content.ReadFromJsonAsync<PostResponse>())!.Id;

    private async Task<int> CreateCommentAsync(HttpClient client, int postId, string message = "hello") =>
        (await (await client.PostAsJsonAsync($"/api/posts/{postId}/comments", new CreateCommentRequest(message))).Content.ReadFromJsonAsync<CommentResponse>())!.Id;

    // ---- Blocking ----

    [Fact]
    public async Task Blocking_lists_the_user_and_is_reversible()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory, "Owner");
        var (_, stranger) = await ApiHelpers.NewUserAsync(factory, "Stella", "Fox");

        var block = await client.PostAsJsonAsync("/api/blocks", new BlockUserRequest(stranger.UserId));
        var list = await client.GetFromJsonAsync<SafetyListEntryResponse[]>("/api/blocks");
        var unblock = await client.DeleteAsync($"/api/blocks/{stranger.UserId}");
        var listAfter = await client.GetFromJsonAsync<SafetyListEntryResponse[]>("/api/blocks");

        Assert.Equal(HttpStatusCode.OK, block.StatusCode);
        var entry = Assert.Single(list!);
        Assert.Equal(stranger.UserId, entry.UserId);
        Assert.Equal("Stella F.", entry.DisplayName);
        Assert.Equal(HttpStatusCode.OK, unblock.StatusCode);
        Assert.Empty(listAfter!);
    }

    [Fact]
    public async Task Blocking_twice_does_not_duplicate_and_cannot_target_yourself()
    {
        var (client, me) = await ApiHelpers.NewUserAsync(factory);
        var (_, other) = await ApiHelpers.NewUserAsync(factory, "Other");

        await client.PostAsJsonAsync("/api/blocks", new BlockUserRequest(other.UserId));
        var second = await client.PostAsJsonAsync("/api/blocks", new BlockUserRequest(other.UserId));
        var self = await client.PostAsJsonAsync("/api/blocks", new BlockUserRequest(me.UserId));
        var list = await client.GetFromJsonAsync<SafetyListEntryResponse[]>("/api/blocks");

        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);
        Assert.Single(list!);
    }

    [Fact]
    public async Task Blocking_an_unknown_user_returns_404()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);

        var response = await client.PostAsJsonAsync("/api/blocks", new BlockUserRequest("does-not-exist"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Unblocking_someone_not_blocked_returns_404()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);

        var response = await client.DeleteAsync("/api/blocks/some-id");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task A_blocked_user_can_no_longer_comment_on_the_blockers_posts()
    {
        var (owner, ownerLogin) = await ApiHelpers.NewUserAsync(factory, "Owner");
        var (stranger, strangerLogin) = await ApiHelpers.NewUserAsync(factory, "Stranger");
        var postId = await CreatePostAsync(owner);
        await CreateCommentAsync(stranger, postId, "first comment, before the block");

        await owner.PostAsJsonAsync("/api/blocks", new BlockUserRequest(strangerLogin.UserId));
        var blockedAttempt = await stranger.PostAsJsonAsync($"/api/posts/{postId}/comments", new CreateCommentRequest("let me in"));

        Assert.Equal(HttpStatusCode.Forbidden, blockedAttempt.StatusCode);

        // The owner also stops seeing the stranger's earlier comment ...
        var ownersView = await owner.GetFromJsonAsync<CommentResponse[]>($"/api/posts/{postId}/comments");
        Assert.Empty(ownersView!);

        // ... but someone who hasn't blocked them still can.
        var (bystander, _) = await ApiHelpers.NewUserAsync(factory, "Bystander");
        var bystanderPost = await CreatePostAsync(bystander);
        await bystander.PostAsJsonAsync($"/api/posts/{bystanderPost}/comments", new CreateCommentRequest("hi"));
        var strangerStillComments = await stranger.PostAsJsonAsync($"/api/posts/{bystanderPost}/comments", new CreateCommentRequest("still allowed here"));
        Assert.Equal(HttpStatusCode.OK, strangerStillComments.StatusCode);
    }

    // ---- Muting ----

    [Fact]
    public async Task Muting_hides_comments_for_the_muter_only_and_stays_silent()
    {
        var (owner, _) = await ApiHelpers.NewUserAsync(factory, "Owner");
        var (other, otherLogin) = await ApiHelpers.NewUserAsync(factory, "Quiet", "Guy");
        var postId = await CreatePostAsync(owner);
        await CreateCommentAsync(other, postId, "hello there");

        var mute = await owner.PostAsJsonAsync("/api/mutes", new MuteUserRequest(otherLogin.UserId));
        var ownersView = await owner.GetFromJsonAsync<CommentResponse[]>($"/api/posts/{postId}/comments");
        var stillAllowedToComment = await other.PostAsJsonAsync($"/api/posts/{postId}/comments", new CreateCommentRequest("still here"));
        var otherSeesTheirOwnComments = await other.GetFromJsonAsync<CommentResponse[]>($"/api/posts/{postId}/comments");

        Assert.Equal(HttpStatusCode.OK, mute.StatusCode);
        Assert.Empty(ownersView!);
        // Muting is one-sided: the muted person is never blocked and never finds out.
        Assert.Equal(HttpStatusCode.OK, stillAllowedToComment.StatusCode);
        Assert.Equal(2, otherSeesTheirOwnComments!.Length);
    }

    [Fact]
    public async Task Muted_guestbook_authors_are_hidden_only_for_the_muter()
    {
        var (muter, _) = await ApiHelpers.NewUserAsync(factory, "Muter");
        var (author, authorLogin) = await ApiHelpers.NewUserAsync(factory, "Gail", "Storm");
        var (reader, _) = await ApiHelpers.NewUserAsync(factory, "Reader");
        var message = $"guestbook entry {Guid.NewGuid():N}";
        await author.PostAsJsonAsync("/api/guestbook", new CreateGuestbookEntryRequest(message));

        await muter.PostAsJsonAsync("/api/mutes", new MuteUserRequest(authorLogin.UserId));
        var muterView = await muter.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");
        var readerView = await reader.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");

        Assert.DoesNotContain(muterView!, e => e.Message == message);
        Assert.Contains(readerView!, e => e.Message == message);
    }

    [Fact]
    public async Task Unmuting_removes_the_entry_from_the_list()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);
        var (_, other) = await ApiHelpers.NewUserAsync(factory, "Other");
        await client.PostAsJsonAsync("/api/mutes", new MuteUserRequest(other.UserId));

        var unmute = await client.DeleteAsync($"/api/mutes/{other.UserId}");
        var list = await client.GetFromJsonAsync<SafetyListEntryResponse[]>("/api/mutes");

        Assert.Equal(HttpStatusCode.OK, unmute.StatusCode);
        Assert.Empty(list!);
    }

    // ---- Reporting ----

    [Fact]
    public async Task Reporting_a_comment_succeeds_with_a_reason()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);
        var postId = await CreatePostAsync(client);
        var commentId = await CreateCommentAsync(client, postId);

        var response = await client.PostAsJsonAsync("/api/reports", new CreateReportRequest("comment", commentId, "Spam oder Werbung"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Reporting_a_guestbook_entry_succeeds()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);
        var entry = await (await client.PostAsJsonAsync("/api/guestbook", new CreateGuestbookEntryRequest("hi"))).Content.ReadFromJsonAsync<GuestbookEntryResponse>();

        var response = await client.PostAsJsonAsync("/api/reports", new CreateReportRequest("guestbookEntry", entry!.Id, "Unangemessene Inhalte"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("comment", 999999, "Spam", HttpStatusCode.NotFound)]
    [InlineData("postIt", 1, "Spam", HttpStatusCode.BadRequest)]
    public async Task Invalid_reports_are_rejected(string targetType, int targetId, string reason, HttpStatusCode expected)
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);

        var response = await client.PostAsJsonAsync("/api/reports", new CreateReportRequest(targetType, targetId, reason));

        Assert.Equal(expected, response.StatusCode);
    }

    [Fact]
    public async Task A_report_without_a_reason_is_rejected()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);
        var postId = await CreatePostAsync(client);
        var commentId = await CreateCommentAsync(client, postId);

        var response = await client.PostAsJsonAsync("/api/reports", new CreateReportRequest("comment", commentId, ""));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Safety_endpoints_require_a_token()
    {
        var client = factory.CreateClient();

        var response = await client.GetAsync("/api/blocks");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
