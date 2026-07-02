// messages.js
window.typingTimeout = null;
window.messageIds = new Set();

function deleteMessage(messageId) {
  if (confirm("Are you sure you want to delete this message?")) {
    window.socket.emit("delete message", { messageId, recipient: window.currentRecipient });
    $(`.message[data-id="${messageId}"]`).fadeOut(300, function() { $(this).remove(); });
  }
}

function hideImagePreview() {
  $("#imagePreviewContainer").addClass("d-none");
  $("#imagePreviewImg").attr("src", "");
  $("#imageSendingLabel").addClass("d-none");
}

function setSendingState(isSending) {
  $("#sendBtn").prop("disabled", isSending);
  if (isSending) {
    $("#imageSendingLabel").removeClass("d-none");
  } else {
    $("#imageSendingLabel").addClass("d-none");
  }
}

$(function() {
  $("#message").on("input", function() {
    if (!window.currentRecipient) return;
    clearTimeout(window.typingTimeout);
    window.socket.emit("typing", { recipient: window.currentRecipient });
    window.typingTimeout = setTimeout(() => {
      window.socket.emit("stop typing", { recipient: window.currentRecipient });
    }, 2000);
  });

  // Show a thumbnail preview as soon as an image is picked
  $("#image").on("change", function() {
    const file = this.files[0];
    if (!file) {
      hideImagePreview();
      return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
      $("#imagePreviewImg").attr("src", e.target.result);
      $("#imagePreviewContainer").removeClass("d-none");
    };
    reader.readAsDataURL(file);
  });

  // Let the user cancel the attachment before sending
  $("#removeImagePreview").on("click", function() {
    $("#image").val("");
    hideImagePreview();
  });

  $("#form").submit(function(event) {
    event.preventDefault();
    const message = $("#message").val().trim();
    const fileInput = $("#image")[0];
    const formData = new FormData();

    if (!window.currentRecipient) {
      alert("Please select a user to send a message to!");
      return;
    }

    if (message || fileInput.files.length > 0) {
      if (fileInput.files.length > 0) {
        formData.append("image", fileInput.files[0]);
        setSendingState(true);
        $.ajax({
          url: "/upload",
          type: "POST",
          data: formData,
          processData: false,
          contentType: false,
          success: function(data) {
            window.socket.emit("private message", {
              recipient: window.currentRecipient,
              message: message,
              imageUrl: data.imageUrl
            });
            const time = new Date().toLocaleTimeString();
            insertDateSeparatorIfNeeded(new Date());
            if (message) {
              $("#messages").append(
                `<div class="message sent" data-id="${Date.now()}">
                  <span class="content">${message}</span>
                  <span class="timestamp">${time}</span>
                  <span class="status"></span>
                  <button class="delete-btn" onclick="deleteMessage(this.parentElement.dataset.id)" title="Delete"><i class="fas fa-trash"></i></button>
                </div>`
              ).children().last().hide().fadeIn(300);
            }
            $("#messages").append(
              `<div class="message sent" data-id="${Date.now()}">
                <img src="${data.imageUrl}" class="img-fluid message-img" data-image-url="${data.imageUrl}"/>
                <span class="timestamp">${time}</span>
                <span class="status"></span>
                <button class="delete-btn" onclick="deleteMessage(this.parentElement.dataset.id)" title="Delete"><i class="fas fa-trash"></i></button>
              </div>`
            ).children().last().hide().fadeIn(300);
            $("#message").val("");
            document.getElementById("message").style.height = "auto"; // reset auto-grow height
            $("#image").val("");
            hideImagePreview();
            setSendingState(false);
            scrollMessages(true);
          },
          error: function(err) {
            console.error("Image upload failed:", err);
            alert("Failed to upload image!");
            setSendingState(false);
          }
        });
      } else {
        window.socket.emit("private message", { recipient: window.currentRecipient, message });
        const time = new Date().toLocaleTimeString();
        insertDateSeparatorIfNeeded(new Date());
        $("#messages").append(
          `<div class="message sent" data-id="${Date.now()}">
            <span class="content">${message}</span>
            <span class="timestamp">${time}</span>
            <span class="status"></span>
            <button class="delete-btn" onclick="deleteMessage(this.parentElement.dataset.id)" title="Delete"><i class="fas fa-trash"></i></button>
          </div>`
        ).children().last().hide().fadeIn(300);
        $("#message").val("");
            document.getElementById("message").style.height = "auto"; // reset auto-grow height
        scrollMessages(true);
      }
    }
  });

  window.socket.on("private message", function({ sender, message, imageUrl, id }) {
    if (window.currentRecipient === sender) {
      // Decide before appending, since appending changes the scroll height
      const wasNearBottom = isNearBottom();
      const time = new Date().toLocaleTimeString();
      window.messageIds.add(id);
      const messageClass = sender === "AI Assistant" ? "received ai-message" : "received";
      insertDateSeparatorIfNeeded(new Date());
      if (message) {
        // Convert Markdown to HTML if sender is AI Assistant
        const displayMessage = sender === "AI Assistant" ? marked.parse(message) : message;
        $("#messages").append(
          `<div class="message ${messageClass}" data-id="${id}">
            <span class="content">${displayMessage}</span>
            <span class="timestamp">${time}</span>
          </div>`
        ).children().last().hide().fadeIn(300);
      }
      if (imageUrl) {
        $("#messages").append(
          `<div class="message ${messageClass}" data-id="${id}">
            <img src="${imageUrl}" class="img-fluid message-img" data-image-url="${imageUrl}"/>
            <span class="timestamp">${time}</span>
          </div>`
        ).children().last().hide().fadeIn(300);
      }
      $("#notificationSound")[0].play();

      // Only auto-scroll if the user was already near the bottom.
      // Otherwise let them keep reading and surface a "new messages" button.
      if (wasNearBottom) {
        scrollMessages(true);
      } else {
        window.pendingNewMessages = (window.pendingNewMessages || 0) + 1;
        $("#scrollToBottomBadge").removeClass("d-none").text(window.pendingNewMessages > 9 ? "9+" : window.pendingNewMessages);
        showScrollToBottomBtn();
      }

      if (sender !== "AI Assistant") {
        window.socket.emit("message read", { messageId: id, recipient: window.currentRecipient });
      }
    } else {
      $(`.user-item[data-username="${sender}"]`).addClass("unread");
      incrementUnread(sender);
    }
  });

  window.socket.on("typing", function({ sender }) {
    if (window.currentRecipient === sender && sender !== "AI Assistant") { // No typing for AI
      $("#typingIndicator").html(
        `<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span> ${sender} is typing...`
      );
    }
  });

  window.socket.on("stop typing", function({ sender }) {
    if (window.currentRecipient === sender && sender !== "AI Assistant") {
      $("#typingIndicator").text("");
    }
  });

  window.socket.on("message history", function(messages) {
    $("#messages").empty();
    window.lastRenderedDate = null; // fresh separators for this conversation
    messages.forEach(msg => {
      const msgDate = new Date(msg.timestamp);
      const time = msgDate.toLocaleTimeString();
      const isSent = msg.sender !== window.currentRecipient;
      const messageClass = isSent ? "sent" : "received";
      insertDateSeparatorIfNeeded(msgDate);
      if (msg.message) {
        $("#messages").append(
          `<div class="message ${messageClass}" data-id="${msg.id}">
            <span class="content">${msg.message}</span>
            <span class="timestamp">${time}</span>
            ${isSent ? `<span class="status">${msg.readd ? 'Seen' : 'Sent'}</span>` : ''}
            ${isSent ? `<button class="delete-btn" onclick="deleteMessage('${msg.id}')" title="Delete"><i class="fas fa-trash"></i></button>` : ''}
          </div>`
        );
      }
      if (msg.image_url) {
        $("#messages").append(
          `<div class="message ${messageClass}" data-id="${msg.id}">
            <img src="${msg.image_url}" class="img-fluid message-img" data-image-url="${msg.image_url}"/>
            <span class="timestamp">${time}</span>
            ${isSent ? `<span class="status">${msg.readd ? 'Seen' : 'Sent'}</span>` : ''}
            ${isSent ? `<button class="delete-btn" onclick="deleteMessage('${msg.id}')" title="Delete"><i class="fas fa-trash"></i></button>` : ''}
          </div>`
        );
      }
    });
    scrollMessages(true); // jump to the latest message when a conversation opens
  });

  window.socket.on("message read", function({ messageId }) {
    $(`.message[data-id="${messageId}"] .status`).text("Seen").addClass("seen");
  });

  window.socket.on("message deleted", function({ messageId }) {
    $(`.message[data-id="${messageId}"]`).fadeOut(300, function() { $(this).remove(); });
  });

  // Add click handler for images to open the preview modal
  $("#messages").on("click", ".message-img", function() {
    const imageUrl = $(this).data("image-url");
    console.log("Image URL for preview:", imageUrl); // Debug: Log the URL
    $("#imageModalImg").attr("src", imageUrl);
    $("#imageModal").modal("show");
  });
});