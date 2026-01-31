import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) { }

  // ==================== MESSAGES ====================

  async getRecentMessages(limit = 50) {
    return this.prisma.message.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async createMessage(username: string, content: string) {
    return this.prisma.message.create({
      data: { username, content },
    });
  }

  // ==================== POLLS ====================

  async getRecentPolls(limit = 10) {
    const polls = await this.prisma.poll.findMany({
      include: { votes: true },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return polls.map((poll) => this.formatPollWithVotes(poll));
  }

  async createPoll(question: string, options: string[], username: string) {
    const optionsArray = options.map((text) => ({ text, votes: 0 }));

    return this.prisma.poll.create({
      data: {
        question,
        options: optionsArray,
        createdBy: username,
      },
    });
  }

  async vote(pollId: number, username: string, optionIndex: number) {
    // Check if user already voted
    const existingVote = await this.prisma.vote.findUnique({
      where: {
        pollId_username: { pollId, username },
      },
    });

    if (existingVote) {
      // ✅ UPDATE vote thay vì throw error
      await this.prisma.vote.update({
        where: {
          pollId_username: { pollId, username },
        },
        data: { optionIndex },
      });
    } else {
      // Create new vote
      await this.prisma.vote.create({
        data: { pollId, username, optionIndex },
      });
    }

    // Get updated poll
    const poll = await this.prisma.poll.findUnique({
      where: { id: pollId },
      include: { votes: true },
    });

    return this.formatPollWithVotes(poll);
  }

  // ==================== HELPER METHODS ====================

  private formatPollWithVotes(poll: any) {
    const options = poll.options as any[];
    const voteCounts = new Array(options.length).fill(0);

    // Count votes for each option
    poll.votes.forEach((vote) => {
      if (vote.optionIndex < options.length) {
        voteCounts[vote.optionIndex]++;
      }
    });

    return {
      id: poll.id,
      question: poll.question,
      createdBy: poll.createdBy,
      options: options.map((opt, idx) => ({
        text: opt.text,
        votes: voteCounts[idx],
      })),
      totalVotes: poll.votes.length,
      createdAt: poll.createdAt,
    };
  }
}