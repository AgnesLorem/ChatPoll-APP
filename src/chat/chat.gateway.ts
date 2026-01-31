import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service.js';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  }
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  // In-memory storage for online users
  private onlineUsers = new Map<string, string>(); // socketId -> username

  constructor(private chatService: ChatService) { }

  // ==================== CONNECTION HANDLERS ====================

  handleConnection(client: Socket) {
    console.log(`✅ Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const username = this.onlineUsers.get(client.id);

    if (username) {
      this.onlineUsers.delete(client.id);
      console.log(`❌ User disconnected: ${username} (${client.id})`);

      // Broadcast updated online users list
      this.broadcastOnlineUsers();
    }
  }

  // ==================== USER JOIN ====================

  @SubscribeMessage('join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { username: string },
  ) {
    if (!data.username) {
      return { error: 'Username is required' };
    }

    this.onlineUsers.set(client.id, data.username);
    console.log(`👤 User joined: ${data.username} (${client.id})`);

    // Broadcast updated online users list
    this.broadcastOnlineUsers();

    return { success: true, message: 'Joined successfully' };
  }

  // ==================== CHAT MESSAGES ====================

  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { username: string; content: string },
  ) {
    if (!data.username || !data.content) {
      return { error: 'Username and content are required' };
    }

    try {
      const message = await this.chatService.createMessage(
        data.username,
        data.content,
      );

      // Broadcast message to all connected clients
      this.server.emit('new_message', {
        id: message.id,
        username: message.username,
        content: message.content,
        createdAt: message.createdAt,
      });

      console.log(`💬 Message from ${data.username}: ${data.content}`);

      return { success: true };
    } catch (error) {
      console.error('Error sending message:', error);
      return { error: error.message };
    }
  }

  @SubscribeMessage('get_messages')
  async handleGetMessages() {
    try {
      const messages = await this.chatService.getRecentMessages(50);
      return messages.reverse(); // Return oldest first
    } catch (error) {
      console.error('Error getting messages:', error);
      return [];
    }
  }

  // ==================== POLLS ====================

  @SubscribeMessage('create_poll')
  async handleCreatePoll(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: {
      question: string;
      options: string[];
      username: string;
    },
  ) {
    if (!data.question || !data.options || data.options.length < 2) {
      return { error: 'Question and at least 2 options are required' };
    }

    if (!data.username) {
      return { error: 'Username is required' };
    }

    try {
      const poll = await this.chatService.createPoll(
        data.question,
        data.options,
        data.username,
      );

      const formattedPoll = {
        id: poll.id,
        question: poll.question,
        createdBy: data.username,
        options: (poll.options as any[]).map((opt) => ({
          text: opt.text,
          votes: 0,
        })),
        totalVotes: 0,
        createdAt: poll.createdAt,
      };

      // Broadcast new poll to all clients
      this.server.emit('new_poll', formattedPoll);

      console.log(`📊 Poll created by ${data.username}: ${data.question}`);

      return { success: true, poll: formattedPoll };
    } catch (error) {
      console.error('Error creating poll:', error);
      return { error: error.message };
    }
  }

  @SubscribeMessage('vote')
  async handleVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: {
      pollId: number;
      username: string;
      optionIndex: number;
    },
  ) {
    if (!data.pollId || data.optionIndex === undefined || !data.username) {
      return { error: 'Poll ID, username, and option index are required' };
    }

    try {
      const updatedPoll = await this.chatService.vote(
        data.pollId,
        data.username,
        data.optionIndex,
      );

      // Broadcast updated poll results to all clients
      this.server.emit('poll_updated', {
        pollId: updatedPoll.id,
        options: updatedPoll.options,
        totalVotes: updatedPoll.totalVotes,
      });

      console.log(`🗳️ Vote recorded: ${data.username} voted on poll ${data.pollId}`);

      return { success: true };
    } catch (error) {
      console.error('Error voting:', error);
      return { error: error.message };
    }
  }

  @SubscribeMessage('get_polls')
  async handleGetPolls() {
    try {
      return await this.chatService.getRecentPolls(10);
    } catch (error) {
      console.error('Error getting polls:', error);
      return [];
    }
  }

  // ==================== ONLINE USERS ====================

  @SubscribeMessage('get_online_users')
  handleGetOnlineUsers() {
    const users = Array.from(this.onlineUsers.values());
    return users;
  }

  private broadcastOnlineUsers() {
    const users = Array.from(this.onlineUsers.values());
    this.server.emit('online_users', users);
    console.log(`👥 Online users: ${users.length}`);
  }
}